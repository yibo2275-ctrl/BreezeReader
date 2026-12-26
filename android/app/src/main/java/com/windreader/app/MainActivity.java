package com.windreader.app;

import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.KeyEvent;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

import java.util.Locale;
import java.util.UUID;

public class MainActivity extends BridgeActivity {
    private TextToSpeech systemTts;
    private boolean systemTtsReady = false;
    private OfflineAiTtsManager aiTtsManager;
    private volatile boolean volumeKeyTurnEnabled = false;
    private int lastStatusBarPx = 0;
    private int lastNavBarPx = 0;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 1. 适配安卓全面屏与手势导航栏（Edge-to-Edge + 透明手势条）
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setNavigationBarContrastEnforced(false);
        }
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(true);
            controller.setAppearanceLightNavigationBars(true);
        }

        ViewCompat.setOnApplyWindowInsetsListener(getWindow().getDecorView(), (v, windowInsets) -> {
            Insets bars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
            lastStatusBarPx = bars.top;
            lastNavBarPx = bars.bottom;
            injectInsetsToWeb();
            return windowInsets;
        });

        // 2. 初始化内置离线 AI 语音引擎（Sherpa-ONNX fanchen-C 187音色）与系统 TTS 兜底
        aiTtsManager = new OfflineAiTtsManager(this);
        aiTtsManager.preloadAsync();
        initSystemTts();

        // 3. 挂载原生 JS 桥接
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.addJavascriptInterface(new AndroidNativeBridge(), "AndroidNative");
        }

        // 4. 适配安卓系统侧滑返回手势
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                if (wv == null) {
                    moveTaskToBack(true);
                    return;
                }
                wv.evaluateJavascript(
                        "(function(){ if (typeof window.__onAndroidBack === 'function') { return window.__onAndroidBack() ? 'HANDLED' : 'EXIT'; } return 'EXIT'; })()",
                        result -> {
                            if (result == null || !result.contains("HANDLED")) {
                                moveTaskToBack(true);
                            }
                        }
                );
            }
        });
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (volumeKeyTurnEnabled) {
            int code = event.getKeyCode();
            if (code == KeyEvent.KEYCODE_VOLUME_DOWN || code == KeyEvent.KEYCODE_VOLUME_UP) {
                if (event.getAction() == KeyEvent.ACTION_DOWN) {
                    String dir = (code == KeyEvent.KEYCODE_VOLUME_DOWN) ? "next" : "prev";
                    evalJs("window.__onAndroidVolumeKey && window.__onAndroidVolumeKey('" + dir + "')");
                }
                return true;
            }
        }
        return super.dispatchKeyEvent(event);
    }

    @Override
    public void onResume() {
        super.onResume();
        injectInsetsToWeb();
    }

    @Override
    public void onDestroy() {
        if (aiTtsManager != null) {
            aiTtsManager.release();
            aiTtsManager = null;
        }
        if (systemTts != null) {
            systemTts.stop();
            systemTts.shutdown();
            systemTts = null;
        }
        super.onDestroy();
    }

    private void initSystemTts() {
        systemTts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS && systemTts != null) {
                int res = systemTts.setLanguage(Locale.SIMPLIFIED_CHINESE);
                if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                    res = systemTts.setLanguage(Locale.CHINESE);
                }
                systemTtsReady = (res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED);
                systemTts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) {}

                    @Override
                    public void onDone(String utteranceId) {
                        if (utteranceId != null && utteranceId.endsWith("_LAST")) {
                            runOnUiThread(() -> evalJs("window.__onAndroidTtsEnd && window.__onAndroidTtsEnd()"));
                        }
                    }

                    @Override
                    public void onError(String utteranceId) {
                        runOnUiThread(() -> evalJs("window.__onAndroidTtsError && window.__onAndroidTtsError('系统语音朗读中断')"));
                    }
                });
            }
        });
    }

    private void injectInsetsToWeb() {
        float density = getResources().getDisplayMetrics().density;
        if (density <= 0) density = 1f;
        int topDp = Math.round(lastStatusBarPx / density);
        int bottomDp = Math.round(lastNavBarPx / density);
        evalJs(
                "document.documentElement.style.setProperty('--android-status-bar','" + topDp + "px');" +
                "document.documentElement.style.setProperty('--android-nav-bar','" + bottomDp + "px');"
        );
    }

    private void evalJs(String js) {
        WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv != null) {
            wv.post(() -> wv.evaluateJavascript(js, null));
        }
    }

    private class AndroidNativeBridge {
        @JavascriptInterface
        public String getBatteryInfo() {
            int level = -1;
            boolean charging = false;
            try {
                IntentFilter filter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
                Intent batteryStatus = registerReceiver(null, filter);
                if (batteryStatus != null) {
                    int rawLevel = batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                    int scale = batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
                    if (rawLevel >= 0 && scale > 0) {
                        level = Math.round((rawLevel * 100f) / scale);
                    }
                    int status = batteryStatus.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
                    charging = (status == BatteryManager.BATTERY_STATUS_CHARGING
                            || status == BatteryManager.BATTERY_STATUS_FULL);
                }
            } catch (Exception ignored) {
            }
            return "{\"level\":" + level + ",\"charging\":" + charging + "}";
        }

        @JavascriptInterface
        public String getSafeInsets() {
            float density = getResources().getDisplayMetrics().density;
            if (density <= 0) density = 1f;
            int topDp = Math.round(lastStatusBarPx / density);
            int bottomDp = Math.round(lastNavBarPx / density);
            return "{\"top\":" + topDp + ",\"bottom\":" + bottomDp + "}";
        }

        @JavascriptInterface
        public void setVolumeKeyTurn(boolean enabled) {
            volumeKeyTurnEnabled = enabled;
        }

        @JavascriptInterface
        public void setStatusBarDark(boolean isDarkBg) {
            runOnUiThread(() -> {
                WindowInsetsControllerCompat ctrl =
                        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
                if (ctrl != null) {
                    ctrl.setAppearanceLightStatusBars(!isDarkBg);
                    ctrl.setAppearanceLightNavigationBars(!isDarkBg);
                }
            });
        }

        @JavascriptInterface
        public String getAiTtsInfo() {
            boolean avail = aiTtsManager != null && aiTtsManager.isAvailable();
            int count = aiTtsManager != null ? aiTtsManager.getNumSpeakers() : 0;
            return "{\"available\":" + avail + ",\"numSpeakers\":" + count + "}";
        }

        @JavascriptInterface
        public boolean speakAi(String text, int speakerId, float rate) {
            if (aiTtsManager == null || !aiTtsManager.isAvailable()) return false;
            if (systemTts != null) systemTts.stop();
            aiTtsManager.speak(text, speakerId, rate, new OfflineAiTtsManager.Callback() {
                @Override
                public void onComplete() {
                    runOnUiThread(() -> evalJs("window.__onAndroidTtsEnd && window.__onAndroidTtsEnd()"));
                }

                @Override
                public void onError(String message) {
                    String safeMsg = message == null ? "AI 语音播放失败" : message.replace("'", "");
                    runOnUiThread(() -> evalJs("window.__onAndroidTtsError && window.__onAndroidTtsError('" + safeMsg + "')"));
                }
            });
            return true;
        }

        @JavascriptInterface
        public boolean isTtsAvailable() {
            return (aiTtsManager != null && aiTtsManager.isAvailable())
                    || (systemTts != null && systemTtsReady);
        }

        @JavascriptInterface
        public boolean speak(String text, float rate) {
            if (aiTtsManager != null) aiTtsManager.stop();
            if (systemTts == null || !systemTtsReady || text == null || text.trim().isEmpty()) {
                return false;
            }
            systemTts.stop();
            systemTts.setSpeechRate(Math.max(0.5f, Math.min(2.0f, rate)));

            String clean = text.trim();
            int chunkSize = 600;
            int totalChunks = (clean.length() + chunkSize - 1) / chunkSize;
            String batchId = UUID.randomUUID().toString();
            for (int i = 0; i < totalChunks; i++) {
                int start = i * chunkSize;
                int end = Math.min(clean.length(), start + chunkSize);
                String chunk = clean.substring(start, end);
                String uid = batchId + (i == totalChunks - 1 ? "_LAST" : "_" + i);
                int mode = (i == 0) ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD;
                systemTts.speak(chunk, mode, null, uid);
            }
            return true;
        }

        @JavascriptInterface
        public void stopSpeak() {
            if (aiTtsManager != null) aiTtsManager.stop();
            if (systemTts != null) systemTts.stop();
        }
    }
}
