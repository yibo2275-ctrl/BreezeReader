/**
 * 跨端听书（TTS）引擎
 * - 优先使用「微软 Edge 神经语音」（经由私人服务器 /breeze/tts 合成，接近真人主播，手机端与网页端通用，支持后台预加载下一句无缝播放）
 * - 断网或手动选择时，回退至手机系统原生离线 TTS / 浏览器 Web Speech API
 */
import { cloudSyncService } from '@/core/sync'

export interface TtsCallbacks {
  onEnd?: () => void
  onError?: (msg: string) => void
}

export interface TtsVoicePreset {
  id: string
  name: string
  tag: string
  engine: 'cloud' | 'system'
  voiceId: string
}

export const TTS_VOICE_PRESETS: TtsVoicePreset[] = [
  { id: 'xiaoxiao', name: '晓晓 · 温柔女声', tag: '温柔', engine: 'cloud', voiceId: 'zh-CN-XiaoxiaoNeural' },
  { id: 'xiaoyi', name: '晓伊 · 元气萌妹', tag: '萌妹', engine: 'cloud', voiceId: 'zh-CN-XiaoyiNeural' },
  { id: 'hsiaochen', name: '晓臻 · 温柔御姐', tag: '御姐', engine: 'cloud', voiceId: 'zh-TW-HsiaoChenNeural' },
  { id: 'xiaobei', name: '晓北 · 俏皮女声', tag: '生动', engine: 'cloud', voiceId: 'zh-CN-liaoning-XiaobeiNeural' },
  { id: 'yunxi', name: '云希 · 阳光男声', tag: '男声', engine: 'cloud', voiceId: 'zh-CN-YunxiNeural' },
  { id: 'yunjian', name: '云健 · 沉稳说书', tag: '说书', engine: 'cloud', voiceId: 'zh-CN-YunjianNeural' },
  { id: 'yunyang', name: '云扬 · 磁性播音', tag: '磁性', engine: 'cloud', voiceId: 'zh-CN-YunyangNeural' },
  { id: 'system', name: '系统离线语音', tag: '离线', engine: 'system', voiceId: 'system' }
]

interface AndroidNativeApi {
  getBatteryInfo?: () => string
  getSafeInsets?: () => string
  setStatusBarDark?: (isDarkBg: boolean) => void
  setVolumeKeyTurn?: (enabled: boolean) => void
  isTtsAvailable?: () => boolean
  speak?: (text: string, rate: number) => boolean
  stopSpeak?: () => void
}

declare global {
  interface Window {
    AndroidNative?: AndroidNativeApi
    __onAndroidTtsEnd?: () => void
    __onAndroidTtsError?: (msg: string) => void
    __onAndroidBack?: () => boolean
    __onAndroidVolumeKey?: (dir: 'next' | 'prev') => void
  }
}

class TtsEngine {
  private speaking = false
  private rate = 1.0
  private engineMode: 'cloud' | 'system' = 'cloud'
  private voiceId = 'zh-CN-XiaoxiaoNeural'
  private timerId: ReturnType<typeof setTimeout> | null = null
  private activeCallbacks: TtsCallbacks | null = null
  private playGen = 0
  private currentAudio: HTMLAudioElement | null = null
  private currentBlobUrl: string | null = null
  private activeAbort: AbortController | null = null

  isSpeaking(): boolean {
    return this.speaking
  }

  getRate(): number {
    return this.rate
  }

  setRate(rate: number) {
    this.rate = Math.max(0.6, Math.min(2.0, rate))
  }

  getVoiceConfig(): { engine: 'cloud' | 'system'; voiceId: string } {
    return { engine: this.engineMode, voiceId: this.voiceId }
  }

  setVoiceConfig(engine: 'cloud' | 'system', voiceId: string) {
    this.engineMode = engine
    if (voiceId) this.voiceId = voiceId
  }

  setSleepTimer(minutes: number, onExpire?: () => void) {
    this.clearSleepTimer()
    if (minutes <= 0) return
    this.timerId = setTimeout(() => {
      this.stop()
      onExpire?.()
    }, minutes * 60 * 1000)
  }

  clearSleepTimer() {
    if (this.timerId) {
      clearTimeout(this.timerId)
      this.timerId = null
    }
  }

  speak(text: string, callbacks?: TtsCallbacks) {
    this.stop()
    const cleanText = text.trim()
    if (!cleanText) {
      callbacks?.onEnd?.()
      return
    }

    this.activeCallbacks = callbacks || null
    const gen = ++this.playGen

    if (this.engineMode === 'cloud') {
      this.speaking = true
      this.speakCloudQueue(cleanText, gen, callbacks).catch((err) => {
        if (gen !== this.playGen) return
        this.speaking = false
        callbacks?.onError?.(err?.message || '神经语音播放失败，可切换系统离线语音')
      })
      return
    }

    this.speakSystem(cleanText, callbacks)
  }

  private splitSentences(text: string): string[] {
    const out: string[] = []
    let buf = ''
    for (let i = 0; i < text.length; i++) {
      const c = text[i]
      buf += c
      const isEnd = c === '。' || c === '！' || c === '？' || c === '；' || c === '\n' || c === '!' || c === '?'
      if ((isEnd && buf.length >= 12) || buf.length >= 110) {
        const seg = buf.trim()
        if (seg) out.push(seg)
        buf = ''
      }
    }
    const tail = buf.trim()
    if (tail) out.push(tail)
    return out
  }

  private async fetchSentenceAudio(sentence: string, serverUrl: string, headers: Record<string, string>, embedded: boolean): Promise<string> {
    const controller = new AbortController()
    this.activeAbort = controller
    const timer = setTimeout(() => controller.abort(), 20000)
    try {
      const res = await fetch(`${serverUrl}/breeze/tts`, {
        method: 'POST',
        headers,
        credentials: embedded ? 'include' : 'omit',
        signal: controller.signal,
        body: JSON.stringify({
          text: sentence,
          voice: this.voiceId,
          rate: this.rate
        })
      })
      if (res.status === 401 || res.status === 403) {
        throw new Error('请先在「我的 → 云端同步」登录站长账号后使用神经语音')
      }
      if (!res.ok) {
        throw new Error(`语音合成失败（HTTP ${res.status}）`)
      }
      const blob = await res.blob()
      return URL.createObjectURL(blob)
    } finally {
      clearTimeout(timer)
      if (this.activeAbort === controller) this.activeAbort = null
    }
  }

  private playAudioUrl(url: string, gen: number): Promise<void> {
    return new Promise((resolve, reject) => {
      if (gen !== this.playGen) {
        URL.revokeObjectURL(url)
        resolve()
        return
      }
      const audio = new Audio(url)
      this.currentAudio = audio
      this.currentBlobUrl = url
      audio.onended = () => {
        this.cleanupAudio()
        resolve()
      }
      audio.onerror = () => {
        this.cleanupAudio()
        reject(new Error('音频解码播放失败'))
      }
      audio.play().catch((err) => {
        this.cleanupAudio()
        reject(err)
      })
    })
  }

  private async speakCloudQueue(text: string, gen: number, callbacks?: TtsCallbacks) {
    const embedded = cloudSyncService.isEmbeddedWebsiteMode()
    const cfg = await cloudSyncService.getConfig()
    if (!embedded && !cfg.token) {
      throw new Error('请先在「我的 → 云端同步」登录账号，或切换「系统离线语音」')
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (!embedded && cfg.token) {
      headers.Authorization = `Bearer ${cfg.token}`
    }

    const sentences = this.splitSentences(text)
    if (sentences.length === 0) {
      this.speaking = false
      callbacks?.onEnd?.()
      return
    }

    // 预加载管道：播放当前句的同时后台合成下一句，句间零停顿
    let nextPromise: Promise<string> | null = this.fetchSentenceAudio(sentences[0], cfg.serverUrl, headers, embedded)

    for (let i = 0; i < sentences.length; i++) {
      if (gen !== this.playGen) break
      const currentUrl = await nextPromise!
      if (gen !== this.playGen) {
        URL.revokeObjectURL(currentUrl)
        break
      }

      if (i + 1 < sentences.length) {
        nextPromise = this.fetchSentenceAudio(sentences[i + 1], cfg.serverUrl, headers, embedded).catch((e) => {
          throw e
        })
      } else {
        nextPromise = null
      }

      await this.playAudioUrl(currentUrl, gen)
    }

    if (gen === this.playGen) {
      this.speaking = false
      callbacks?.onEnd?.()
    }
  }

  private speakSystem(cleanText: string, callbacks?: TtsCallbacks) {
    if (typeof window !== 'undefined' && window.AndroidNative?.speak) {
      window.__onAndroidTtsEnd = () => {
        if (!this.speaking) return
        this.speaking = false
        const cb = this.activeCallbacks
        this.activeCallbacks = null
        cb?.onEnd?.()
      }
      window.__onAndroidTtsError = (msg: string) => {
        this.speaking = false
        const cb = this.activeCallbacks
        this.activeCallbacks = null
        cb?.onError?.(msg || '系统语音朗读失败')
      }

      const ok = window.AndroidNative.speak(cleanText, this.rate)
      if (ok) {
        this.speaking = true
        return
      }
      this.activeCallbacks = null
      callbacks?.onError?.('手机系统语音引擎未就绪，请检查系统文字转语音设置')
      return
    }

    // #ifdef H5
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(cleanText)
      utterance.lang = 'zh-CN'
      utterance.rate = this.rate
      utterance.onend = () => {
        if (!this.speaking) return
        this.speaking = false
        callbacks?.onEnd?.()
      }
      utterance.onerror = () => {
        this.speaking = false
        callbacks?.onError?.('当前浏览器暂不支持语音朗读')
      }
      this.speaking = true
      window.speechSynthesis.speak(utterance)
      return
    }
    // #endif

    callbacks?.onError?.('当前环境暂不支持离线朗读')
  }

  private cleanupAudio() {
    if (this.currentAudio) {
      try {
        this.currentAudio.pause()
        this.currentAudio.src = ''
      } catch {
        // ignore
      }
      this.currentAudio = null
    }
    if (this.currentBlobUrl) {
      try {
        URL.revokeObjectURL(this.currentBlobUrl)
      } catch {
        // ignore
      }
      this.currentBlobUrl = null
    }
  }

  stop() {
    this.playGen++
    this.speaking = false
    this.activeCallbacks = null
    if (this.activeAbort) {
      try {
        this.activeAbort.abort()
      } catch {
        // ignore
      }
      this.activeAbort = null
    }
    this.cleanupAudio()
    if (typeof window !== 'undefined') {
      window.__onAndroidTtsEnd = undefined
      window.__onAndroidTtsError = undefined
      if (window.AndroidNative?.stopSpeak) {
        window.AndroidNative.stopSpeak()
      }
    }
    // #ifdef H5
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    // #endif
  }
}

export const ttsEngine = new TtsEngine()
