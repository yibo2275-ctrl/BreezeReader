/**
 * 跨端离线听书（TTS）封装
 * - Android APK（Capacitor）：优先使用内置 Sherpa-ONNX (vits-zh-hf-fanchen-C, 187 音色) 离线 AI 语音，可切换系统 TTS 兜底
 * - H5 浏览器端：Web Speech API (speechSynthesis)
 */
export interface TtsCallbacks {
  onEnd?: () => void
  onError?: (msg: string) => void
}

export interface TtsVoicePreset {
  id: string
  name: string
  tag: string
  engine: 'ai' | 'system'
  speakerId: number
}

export const AI_VOICE_PRESETS: TtsVoicePreset[] = [
  { id: 'ai-yujie-1', name: '清冷御姐', tag: '御姐', engine: 'ai', speakerId: 77 },
  { id: 'ai-yujie-2', name: '知性御姐', tag: '御姐', engine: 'ai', speakerId: 120 },
  { id: 'ai-mengmei-1', name: '元气萌妹', tag: '萌妹', engine: 'ai', speakerId: 15 },
  { id: 'ai-mengmei-2', name: '软糯少女', tag: '萌妹', engine: 'ai', speakerId: 33 },
  { id: 'ai-gentle', name: '温柔女声', tag: '温柔', engine: 'ai', speakerId: 99 },
  { id: 'system', name: '系统语音', tag: '系统', engine: 'system', speakerId: -1 }
]

interface AndroidNativeApi {
  getBatteryInfo?: () => string
  getSafeInsets?: () => string
  setStatusBarDark?: (isDarkBg: boolean) => void
  getAiTtsInfo?: () => string
  speakAi?: (text: string, speakerId: number, rate: number) => boolean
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
  private engineMode: 'ai' | 'system' = 'ai'
  private speakerId = 77
  private timerId: ReturnType<typeof setTimeout> | null = null
  private activeCallbacks: TtsCallbacks | null = null

  isSpeaking(): boolean {
    return this.speaking
  }

  getRate(): number {
    return this.rate
  }

  setRate(rate: number) {
    this.rate = Math.max(0.6, Math.min(2.0, rate))
  }

  getVoiceConfig(): { engine: 'ai' | 'system'; speakerId: number } {
    return { engine: this.engineMode, speakerId: this.speakerId }
  }

  setVoiceConfig(engine: 'ai' | 'system', speakerId: number) {
    this.engineMode = engine
    if (speakerId >= 0) {
      this.speakerId = Math.max(0, Math.min(186, Math.round(speakerId)))
    }
  }

  getAiInfo(): { available: boolean; numSpeakers: number } {
    if (typeof window !== 'undefined' && window.AndroidNative?.getAiTtsInfo) {
      try {
        const parsed = JSON.parse(window.AndroidNative.getAiTtsInfo()) as {
          available?: boolean
          numSpeakers?: number
        }
        return {
          available: Boolean(parsed.available),
          numSpeakers: parsed.numSpeakers || 187
        }
      } catch {
        // ignore
      }
    }
    return { available: false, numSpeakers: 0 }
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

    if (typeof window !== 'undefined' && window.AndroidNative) {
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
        cb?.onError?.(msg || '语音朗读失败')
      }

      // 1. 内置离线 AI 语音（Sherpa-ONNX fanchen-C）
      if (this.engineMode === 'ai' && window.AndroidNative.speakAi) {
        const ok = window.AndroidNative.speakAi(cleanText, this.speakerId, this.rate)
        if (ok) {
          this.speaking = true
          return
        }
      }

      // 2. 系统 TTS 引擎兜底
      if (window.AndroidNative.speak) {
        const ok = window.AndroidNative.speak(cleanText, this.rate)
        if (ok) {
          this.speaking = true
          return
        }
        this.activeCallbacks = null
        callbacks?.onError?.('系统语音引擎未就绪，请尝试切换内置 AI 音色')
        return
      }
    }

    // 3. H5 浏览器 Web Speech API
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
