package com.windreader.app;

import android.content.Context;
import android.content.res.AssetManager;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.util.Log;

import com.k2fsa.sherpa.onnx.GeneratedAudio;
import com.k2fsa.sherpa.onnx.OfflineTts;
import com.k2fsa.sherpa.onnx.OfflineTtsConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsKokoroModelConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * 内置 Sherpa-ONNX 离线 AI 语音合成管理器
 * 模型：kokoro-int8-multi-lang-v1_1（103 说话人，3~57 中文女声，58~102 中文男声，支持中英混读）
 */
public class OfflineAiTtsManager {
    private static final String TAG = "OfflineAiTts";
    private static final String MODEL_ASSET_DIR = "tts-model";

    public interface Callback {
        void onComplete();
        void onError(String message);
    }

    private final Context appContext;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicInteger generation = new AtomicInteger(0);

    private volatile OfflineTts offlineTts;
    private volatile boolean initFailed = false;
    private volatile int numSpeakers = 103;
    private volatile AudioTrack currentTrack;

    public OfflineAiTtsManager(Context context) {
        this.appContext = context.getApplicationContext();
    }

    public void preloadAsync() {
        executor.execute(this::ensureInitialized);
    }

    public boolean isAvailable() {
        return !initFailed;
    }

    public int getNumSpeakers() {
        return numSpeakers;
    }

    private synchronized boolean ensureInitialized() {
        if (offlineTts != null) return true;
        if (initFailed) return false;
        try {
            AssetManager assets = appContext.getAssets();
            File dictDir = copyAssetDirToFiles(assets, MODEL_ASSET_DIR + "/dict", "kokoro-dict-v11");
            File espeakDir = copyAssetDirToFiles(assets, MODEL_ASSET_DIR + "/espeak-ng-data", "kokoro-espeak-v11");

            OfflineTtsKokoroModelConfig kokoro = new OfflineTtsKokoroModelConfig();
            kokoro.setModel(MODEL_ASSET_DIR + "/model.int8.onnx");
            kokoro.setVoices(MODEL_ASSET_DIR + "/voices.bin");
            kokoro.setTokens(MODEL_ASSET_DIR + "/tokens.txt");
            kokoro.setLexicon(MODEL_ASSET_DIR + "/lexicon-us-en.txt," + MODEL_ASSET_DIR + "/lexicon-zh.txt");
            kokoro.setLang("zh");
            if (espeakDir != null && espeakDir.exists()) {
                kokoro.setDataDir(espeakDir.getAbsolutePath());
            }
            if (dictDir != null && dictDir.exists()) {
                kokoro.setDictDir(dictDir.getAbsolutePath());
            }

            OfflineTtsModelConfig modelConfig = new OfflineTtsModelConfig();
            modelConfig.setKokoro(kokoro);
            modelConfig.setNumThreads(Math.min(4, Math.max(2, Runtime.getRuntime().availableProcessors() / 2)));
            modelConfig.setDebug(false);
            modelConfig.setProvider("cpu");

            OfflineTtsConfig config = new OfflineTtsConfig();
            config.setModel(modelConfig);
            config.setRuleFsts(
                    MODEL_ASSET_DIR + "/phone-zh.fst," +
                    MODEL_ASSET_DIR + "/date-zh.fst," +
                    MODEL_ASSET_DIR + "/number-zh.fst"
            );

            offlineTts = new OfflineTts(assets, config);
            int spk = offlineTts.numSpeakers();
            if (spk > 0) {
                numSpeakers = spk;
            }
            Log.i(TAG, "Kokoro v1.1 initialized. sampleRate=" + offlineTts.sampleRate() + ", speakers=" + numSpeakers);
            return true;
        } catch (Throwable t) {
            Log.e(TAG, "Failed to initialize Kokoro v1.1", t);
            initFailed = true;
            return false;
        }
    }

    public void speak(String text, int speakerId, float speed, Callback callback) {
        final int token = generation.incrementAndGet();
        stopAudioTrackOnly();

        if (text == null || text.trim().isEmpty()) {
            if (callback != null) callback.onComplete();
            return;
        }

        final float safeSpeed = Math.max(0.6f, Math.min(2.0f, speed));
        final List<String> sentences = splitIntoSentences(text);

        executor.execute(() -> {
            if (token != generation.get()) return;
            if (!ensureInitialized() || offlineTts == null) {
                if (token == generation.get() && callback != null) {
                    callback.onError("内置 AI 语音引擎初始化失败");
                }
                return;
            }

            int safeSid = Math.max(0, Math.min(numSpeakers - 1, speakerId));
            int sampleRate = offlineTts.sampleRate();
            AudioTrack track = createAudioTrack(sampleRate);
            if (track == null) {
                if (token == generation.get() && callback != null) {
                    callback.onError("音频播放器初始化失败");
                }
                return;
            }
            currentTrack = track;

            try {
                track.play();
                for (String sentence : sentences) {
                    if (token != generation.get()) break;
                    if (sentence.trim().isEmpty()) continue;

                    GeneratedAudio audio = offlineTts.generate(sentence, safeSid, safeSpeed);
                    if (token != generation.get()) break;

                    float[] samples = audio != null ? audio.getSamples() : null;
                    if (samples != null && samples.length > 0) {
                        int offset = 0;
                        int chunk = 4096;
                        while (offset < samples.length && token == generation.get()) {
                            int toWrite = Math.min(chunk, samples.length - offset);
                            int written = track.write(samples, offset, toWrite, AudioTrack.WRITE_BLOCKING);
                            if (written <= 0) break;
                            offset += written;
                        }
                    }
                }

                if (token == generation.get()) {
                    if (callback != null) callback.onComplete();
                }
            } catch (Throwable t) {
                Log.e(TAG, "AI TTS playback error", t);
                if (token == generation.get() && callback != null) {
                    callback.onError("AI 语音播报中断");
                }
            } finally {
                releaseTrack(track);
                if (currentTrack == track) {
                    currentTrack = null;
                }
            }
        });
    }

    public void stop() {
        generation.incrementAndGet();
        stopAudioTrackOnly();
    }

    public void release() {
        stop();
        executor.execute(() -> {
            if (offlineTts != null) {
                try {
                    offlineTts.release();
                } catch (Throwable ignored) {
                }
                offlineTts = null;
            }
        });
        executor.shutdown();
    }

    private void stopAudioTrackOnly() {
        AudioTrack track = currentTrack;
        if (track != null) {
            try {
                track.pause();
                track.flush();
                track.stop();
            } catch (Throwable ignored) {
            }
        }
    }

    private void releaseTrack(AudioTrack track) {
        try {
            if (track.getPlayState() == AudioTrack.PLAYSTATE_PLAYING) {
                track.stop();
            }
            track.release();
        } catch (Throwable ignored) {
        }
    }

    private AudioTrack createAudioTrack(int sampleRate) {
        try {
            int minBuf = AudioTrack.getMinBufferSize(
                    sampleRate,
                    AudioFormat.CHANNEL_OUT_MONO,
                    AudioFormat.ENCODING_PCM_FLOAT
            );
            int bufSize = Math.max(minBuf * 2, sampleRate);
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .build();
            AudioFormat format = new AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
                    .setSampleRate(sampleRate)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build();
            return new AudioTrack(attrs, format, bufSize, AudioTrack.MODE_STREAM, AudioManager.AUDIO_SESSION_ID_GENERATE);
        } catch (Throwable t) {
            Log.e(TAG, "createAudioTrack failed", t);
            return null;
        }
    }

    private List<String> splitIntoSentences(String text) {
        List<String> list = new ArrayList<>();
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            sb.append(c);
            boolean isEnd = (c == '。' || c == '！' || c == '？' || c == '；' || c == '\n' || c == '!' || c == '?');
            if ((isEnd && sb.length() >= 8) || sb.length() >= 55) {
                String seg = sb.toString().trim();
                if (!seg.isEmpty()) list.add(seg);
                sb.setLength(0);
            }
        }
        String tail = sb.toString().trim();
        if (!tail.isEmpty()) list.add(tail);
        return list;
    }

    private File copyAssetDirToFiles(AssetManager assets, String assetDir, String targetDirName) throws IOException {
        File outDir = new File(appContext.getFilesDir(), targetDirName);
        if (!outDir.exists() && !outDir.mkdirs()) {
            return null;
        }
        String[] files = assets.list(assetDir);
        if (files == null || files.length == 0) return outDir;

        for (String name : files) {
            String childAsset = assetDir + "/" + name;
            String[] sub = assets.list(childAsset);
            if (sub != null && sub.length > 0) {
                copyAssetDirToFiles(assets, childAsset, targetDirName + "/" + name);
            } else {
                File outFile = new File(outDir, name);
                if (!outFile.exists() || outFile.length() == 0) {
                    try (InputStream in = assets.open(childAsset);
                         FileOutputStream out = new FileOutputStream(outFile)) {
                        byte[] buf = new byte[8192];
                        int len;
                        while ((len = in.read(buf)) > 0) {
                            out.write(buf, 0, len);
                        }
                    }
                }
            }
        }
        return outDir;
    }
}
