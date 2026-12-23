import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { READER_THEMES, type ReaderSettings, type ThemePalette } from '@/types/ebook'
import { storageService } from '@/core/storage'

export const DEFAULT_SETTINGS: ReaderSettings = {
  fontSize: 18,
  lineHeight: 1.85,
  paragraphSpacing: 14,
  paddingX: 22,
  theme: 'warm',
  pageTurnMode: 'slide',
  fontFamily: 'system',
  brightness: 1.0,
  keepScreenOn: true,
  volumeKeyTurn: true,
  traditionalChinese: false,
  autoScrollSpeed: 3,
  dailyGoalMinutes: 30
}

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<ReaderSettings>({ ...DEFAULT_SETTINGS })
  const initialized = ref(false)

  const themePalette = computed<ThemePalette>(() => READER_THEMES[settings.value.theme] || READER_THEMES.paper)

  const fontFamilyCss = computed<string>(() => {
    switch (settings.value.fontFamily) {
      case 'serif':
        return '"Songti SC", "STSong", "Noto Serif SC", Georgia, serif'
      case 'sans':
        return '"PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif'
      default:
        return '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'
    }
  })

  async function init() {
    if (initialized.value) return
    const saved = await storageService.getKV<Partial<ReaderSettings>>('settings')
    if (saved) {
      settings.value = { ...DEFAULT_SETTINGS, ...saved }
    }
    initialized.value = true
  }

  async function updateSettings(patch: Partial<ReaderSettings>) {
    settings.value = { ...settings.value, ...patch }
    await storageService.setKV('settings', { ...settings.value })
  }

  async function resetSettings() {
    settings.value = { ...DEFAULT_SETTINGS }
    await storageService.setKV('settings', { ...settings.value })
  }

  return {
    settings,
    initialized,
    themePalette,
    fontFamilyCss,
    init,
    updateSettings,
    resetSettings
  }
})
