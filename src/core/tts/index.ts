/**
 * 跨端离线听书（TTS）封装
 * - Android APK（Capacitor）：调用 MainActivity 注入的 window.AndroidNative（原生 TextToSpeech，支持系统已安装的所有离线音色/MultiTTS）
 * - H5 浏览器端：Web Speech API (speechSynthesis)
 * - App-Plus（iOS）：AVSpeechSynthesizer
 */
export interface TtsCallbacks {
  onEnd?: () => void
  onError?: (msg: string) => void
}

interface AndroidNativeApi {
  getBatteryInfo?: () => string
  getSafeInsets?: () => string
  setStatusBarDark?: (isDarkBg: boolean) => void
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
  }
}

class TtsEngine {
  private speaking = false
  private rate = 1.0
  private timerId: ReturnType<typeof setTimeout> | null = null
  private activeCallbacks: TtsCallbacks | null = null

  isSpeaking(): boolean {
    return this.speaking
  }

  setRate(rate: number) {
    this.rate = Math.max(0.5, Math.min(2.0, rate))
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

    // 1. 优先使用 Android 原生 TextToSpeech（Capacitor 桥接）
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
      callbacks?.onError?.('请先在手机「系统设置 → 无障碍/文字转语音」中启用中文语音引擎')
      return
    }

    // 2. H5 浏览器 Web Speech API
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

    // 3. App-Plus iOS 兜底
    // #ifdef APP-PLUS
    try {
      const osName = uni.getSystemInfoSync().platform
      if (osName === 'ios') {
        const AVSpeechSynthesizer = plus.ios.importClass('AVSpeechSynthesizer')
        const AVSpeechUtterance = plus.ios.importClass('AVSpeechUtterance')
        const AVSpeechSynthesisVoice = plus.ios.importClass('AVSpeechSynthesisVoice')
        const synth = new AVSpeechSynthesizer()
        const utterance = AVSpeechUtterance.speechUtteranceWithString(cleanText)
        utterance.setVoice(AVSpeechSynthesisVoice.voiceWithLanguage('zh-CN'))
        utterance.setRate(Math.min(0.65, 0.45 * this.rate))
        this.speaking = true
        synth.speakUtterance(utterance)
        return
      }
    } catch {
      // Fallback error below
    }
    // #endif

    callbacks?.onError?.('当前运行环境暂不支持离线朗读')
  }

  stop() {
    this.speaking = false
    this.activeCallbacks = null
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
