<template>
  <view
    class="reader-root"
    :style="{
      backgroundColor: theme.bg,
      color: theme.text,
      fontFamily: settingsStore.fontFamilyCss
    }"
  >
    <!-- 亮度遮罩层（H5 与 App 通用柔和调光） -->
    <view
      v-if="settings.brightness < 0.99"
      class="brightness-dim"
      :style="{ opacity: Math.max(0, 1 - settings.brightness) * 0.72 }"
    />

    <!-- 页眉状态栏 -->
    <view class="reader-header" :style="{ color: theme.secondaryText }">
      <text class="header-chapter">{{ displayText(currentChapterTitle) }}</text>
      <text v-if="ttsActive" class="tts-pill" :style="{ color: theme.accent }" @tap="openTtsPanel">
        朗读中 · 调音色
      </text>
    </view>

    <!-- 加载中 -->
    <view v-if="readerStore.loading" class="loading-center" :style="{ color: theme.secondaryText }">
      正在加载章节内容…
    </view>

    <!-- 模式 A：上下滚动模式 -->
    <scroll-view
      v-else-if="settings.pageTurnMode === 'scroll'"
      scroll-y
      class="scroll-reader"
      :scroll-top="scrollTop"
      @tap="onCenterTap"
    >
      <view
        class="scroll-content"
        :style="{
          paddingLeft: `${settings.paddingX}px`,
          paddingRight: `${settings.paddingX}px`
        }"
      >
        <text
          class="chapter-heading"
          :style="{
            fontSize: `${Math.round(settings.fontSize * 1.28)}px`,
            marginBottom: `${Math.round(settings.paragraphSpacing * 1.4)}px`
          }"
        >
          {{ displayText(currentChapterTitle) }}
        </text>
        <view
          v-for="(para, pIdx) in currentParagraphs"
          :key="pIdx"
          class="scroll-para"
          :class="paragraphHighlightClass(pIdx)"
          :style="{
            fontSize: `${settings.fontSize}px`,
            lineHeight: settings.lineHeight,
            marginBottom: `${settings.paragraphSpacing}px`
          }"
          @longpress.stop="openNoteModal(pIdx, para)"
        >
          {{ displayText(para) }}
        </view>

        <view class="scroll-nav-row">
          <view class="nav-pill" :style="{ borderColor: theme.border }" @tap.stop="goPrevChapter">
            上一章
          </view>
          <view class="nav-pill" :style="{ borderColor: theme.border }" @tap.stop="goNextChapter">
            下一章
          </view>
        </view>
      </view>
    </scroll-view>

    <!-- 模式 B：左右翻页模式（平移 / 覆盖） -->
    <view
      v-else
      class="paged-reader"
      @touchstart="onTouchStart"
      @touchend="onTouchEnd"
      @tap="onPageTap"
    >
      <view
        v-if="currentPage"
        class="page-canvas"
        :class="transitionClass"
        :style="{
          paddingLeft: `${settings.paddingX}px`,
          paddingRight: `${settings.paddingX}px`
        }"
      >
        <view
          v-for="(line, lIdx) in currentPage.lines"
          :key="lIdx"
          class="page-line"
          :class="[
            line.isTitle ? 'is-title' : '',
            line.isFirstLineOfParagraph && !line.isTitle ? 'is-indent' : '',
            paragraphHighlightClass(line.paragraphIndex)
          ]"
          :style="lineStyle(line, lIdx)"
          @longpress.stop="onLineLongPress(line.paragraphIndex)"
        >
          {{ displayText(line.text) }}
        </view>
      </view>
    </view>

    <!-- 页脚信息栏：左下角总进度，右下角时间 + 电池状态 -->
    <view class="reader-footer" :style="{ color: theme.secondaryText }">
      <text class="footer-progress">{{ overallProgress.toFixed(1) }}%</text>
      <view class="footer-status">
        <text class="footer-clock">{{ clockText }}</text>
        <view v-if="batteryLevel >= 0" class="battery-wrap" :title="`${batteryLevel}%`">
          <view class="battery-body" :style="{ borderColor: theme.secondaryText }">
            <view
              class="battery-fill"
              :style="{
                width: `${Math.max(8, Math.min(100, batteryLevel))}%`,
                backgroundColor: batteryCharging ? '#52C41A' : batteryLevel <= 15 ? '#E2524C' : theme.secondaryText
              }"
            />
          </view>
          <view class="battery-cap" :style="{ backgroundColor: theme.secondaryText }" />
          <text v-if="batteryCharging" class="battery-bolt">⚡</text>
        </view>
      </view>
    </view>

    <!-- 顶部悬浮工具栏 -->
    <view
      v-if="toolbarVisible"
      class="top-toolbar"
      :style="{ backgroundColor: theme.surface, borderBottomColor: theme.border }"
    >
      <view class="tool-btn" @tap="goBack">‹ 返回</view>
      <text class="toolbar-title">{{ readerStore.activeBook?.title || '' }}</text>
      <view class="top-right-tools">
        <view class="tool-btn" :style="{ color: isCurrentPageBookmarked ? theme.accent : theme.text }" @tap="handleToggleBookmark">
          {{ isCurrentPageBookmarked ? '★ 已书签' : '☆ 书签' }}
        </view>
      </view>
    </view>

    <!-- 底部悬浮工具栏 -->
    <view
      v-if="toolbarVisible"
      class="bottom-toolbar"
      :style="{ backgroundColor: theme.surface, borderTopColor: theme.border }"
    >
      <view class="chapter-slider-row">
        <text class="chapter-step" @tap="goPrevChapter">上一章</text>
        <slider
          class="chapter-slider"
          :value="currentChapterIndex"
          :min="0"
          :max="Math.max(0, totalChapters - 1)"
          :activeColor="theme.accent"
          block-size="16"
          @change="onChapterSliderChange"
        />
        <text class="chapter-step" @tap="goNextChapter">下一章</text>
      </view>

      <view class="bottom-actions">
        <view class="action-item" @tap="openDrawer">
          <text class="action-icon">☰</text>
          <text class="action-label">目录</text>
        </view>
        <view class="action-item" @tap="toggleNightMode">
          <text class="action-icon">{{ theme.isDark ? '☀' : '☾' }}</text>
          <text class="action-label">{{ theme.isDark ? '日间' : '夜间' }}</text>
        </view>
        <view class="action-item" @tap="openSettings">
          <text class="action-icon">Aa</text>
          <text class="action-label">排版</text>
        </view>
        <view class="action-item" :style="{ color: ttsActive ? theme.accent : theme.text }" @tap="openTtsPanel">
          <text class="action-icon">♪</text>
          <text class="action-label">{{ ttsActive ? '朗读中' : '听书' }}</text>
        </view>
      </view>
    </view>

    <!-- 目录/书签/笔记/搜索抽屉 -->
    <TocDrawer
      :visible="drawerVisible"
      :book-title="readerStore.activeBook?.title || ''"
      :outlines="readerStore.outlines"
      :current-chapter-index="currentChapterIndex"
      :bookmarks="readerStore.bookmarks"
      :notes="readerStore.notes"
      :search-results="readerStore.searchResults"
      :searching="readerStore.searching"
      :theme="theme"
      @close="drawerVisible = false"
      @select-chapter="jumpToChapter"
      @select-bookmark="jumpToBookmark"
      @delete-bookmark="readerStore.deleteBookmark"
      @delete-note="readerStore.deleteNote"
      @export-notes="handleExportNotes"
      @search="readerStore.search"
      @select-search="jumpToSearchResult"
    />

    <!-- 排版与主题面板 -->
    <ReaderSettingsPanel
      :visible="settingsVisible"
      :settings="settings"
      :theme="theme"
      @close="settingsVisible = false"
      @update="handleUpdateSettings"
    />

    <!-- 离线 AI 听书音色与语速面板 -->
    <TtsControlPanel
      :visible="ttsPanelVisible"
      :tts-active="ttsActive"
      :engine="ttsEngineMode"
      :speaker-id="ttsSpeakerId"
      :rate="ttsRate"
      :sleep-minutes="ttsSleepMinutes"
      :theme="theme"
      @close="ttsPanelVisible = false"
      @change-voice="handleChangeTtsVoice"
      @change-rate="handleChangeTtsRate"
      @change-sleep="handleChangeTtsSleep"
      @preview="handlePreviewTtsVoice"
      @toggle-play="handleToggleTtsPlay"
    />

    <!-- 长按划线与批注弹窗 -->
    <view v-if="noteModalVisible" class="note-mask" @tap="noteModalVisible = false">
      <view class="note-card" :style="{ backgroundColor: theme.surface, color: theme.text }" @tap.stop>
        <text class="note-modal-title">划线与想法</text>
        <view class="note-quote-preview" :style="{ backgroundColor: theme.bg, color: theme.secondaryText }">
          {{ selectedParagraphText }}
        </view>
        <view class="color-row">
          <view
            v-for="c in noteColors"
            :key="c.id"
            class="color-dot"
            :class="{ active: selectedNoteColor === c.id }"
            :style="{ backgroundColor: c.hex }"
            @tap="selectedNoteColor = c.id"
          />
        </view>
        <textarea
          v-model="noteInputText"
          class="note-textarea"
          :style="{ backgroundColor: theme.bg, color: theme.text }"
          placeholder="写下你的想法（留空则仅保存划线）…"
        />
        <view class="note-footer">
          <view class="note-btn cancel" @tap="noteModalVisible = false">取消</view>
          <view class="note-btn save" :style="{ backgroundColor: theme.accent }" @tap="confirmSaveNote">保存</view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { useReaderStore } from '@/stores/reader'
import { useSettingsStore } from '@/stores/settings'
import { useBookshelfStore } from '@/stores/bookshelf'
import { paginateChapter } from '@/core/paginator'
import { ttsEngine } from '@/core/tts'
import { storageService } from '@/core/storage'
import { cloudSyncService } from '@/core/sync'
import { toTraditionalChinese } from '@/utils/text'
import type { Bookmark, NoteColor, PageParagraphSlice, PageSlice, ReaderSettings, SearchResult } from '@/types/ebook'
import TocDrawer from '@/components/TocDrawer.vue'
import ReaderSettingsPanel from '@/components/ReaderSettingsPanel.vue'
import TtsControlPanel from '@/components/TtsControlPanel.vue'

const readerStore = useReaderStore()
const settingsStore = useSettingsStore()
const bookshelfStore = useBookshelfStore()

const settings = computed(() => settingsStore.settings)
const theme = computed(() => settingsStore.themePalette)

const viewportWidth = ref(375)
const viewportHeight = ref(640)
const currentChapterIndex = ref(0)
const currentPageIndex = ref(0)
const scrollTop = ref(0)

const toolbarVisible = ref(false)
const drawerVisible = ref(false)
const settingsVisible = ref(false)
const ttsPanelVisible = ref(false)
const ttsActive = ref(false)
const ttsEngineMode = ref<'ai' | 'system'>('ai')
const ttsSpeakerId = ref(3)
const ttsRate = ref(1.0)
const ttsSleepMinutes = ref(0)
const transitionClass = ref('')
const clockText = ref('')
const batteryLevel = ref(-1)
const batteryCharging = ref(false)

// Note modal state
const noteModalVisible = ref(false)
const selectedParagraphIndex = ref(0)
const selectedParagraphText = ref('')
const noteInputText = ref('')
const selectedNoteColor = ref<NoteColor>('amber')
const noteColors: { id: NoteColor; hex: string }[] = [
  { id: 'amber', hex: '#C58A4B' },
  { id: 'green', hex: '#2C5F4F' },
  { id: 'blue', hex: '#3A6EA5' },
  { id: 'rose', hex: '#B85D6C' }
]

let touchStartX = 0
let touchStartY = 0
let ignoreEdgeSwipe = false
let prevAndroidBack: (() => boolean) | undefined
let clockTimer: ReturnType<typeof setInterval> | null = null
let readingTrackTimer: ReturnType<typeof setInterval> | null = null
let autoSyncTimer: ReturnType<typeof setTimeout> | null = null
let lastTrackTime = Date.now()
let lastLightTheme: 'paper' | 'warm' | 'green' = 'warm'

const totalChapters = computed(() => Math.max(1, readerStore.outlines.length))
const currentChapterTitle = computed(() => readerStore.currentChapter?.title || '')
const currentParagraphs = computed(() => readerStore.currentChapter?.paragraphs || [])

const pages = computed<PageSlice[]>(() => {
  if (!readerStore.currentChapter) return []
  return paginateChapter(readerStore.currentChapter, {
    viewportWidth: viewportWidth.value,
    viewportHeight: Math.max(260, viewportHeight.value - 92),
    fontSize: settings.value.fontSize,
    lineHeight: settings.value.lineHeight,
    paragraphSpacing: settings.value.paragraphSpacing,
    paddingX: settings.value.paddingX
  })
})

const currentPage = computed<PageSlice | null>(() => {
  if (pages.value.length === 0) return null
  const safeIdx = Math.min(currentPageIndex.value, pages.value.length - 1)
  return pages.value[safeIdx] || pages.value[0]
})

const overallProgress = computed(() => {
  const chCount = totalChapters.value
  const pageFraction = pages.value.length > 0 ? (currentPageIndex.value + 1) / pages.value.length : 1
  return Math.min(100, ((currentChapterIndex.value + pageFraction) / chCount) * 100)
})

const isCurrentPageBookmarked = computed(() => {
  return readerStore.bookmarks.some(
    (b) => b.chapterIndex === currentChapterIndex.value && b.pageIndex === currentPageIndex.value
  )
})

const highlightedParagraphMap = computed(() => {
  const map = new Map<number, NoteColor>()
  for (const n of readerStore.notes) {
    if (n.chapterIndex === currentChapterIndex.value) {
      map.set(n.paragraphIndex, n.color)
    }
  }
  return map
})

function displayText(raw: string): string {
  return settings.value.traditionalChinese ? toTraditionalChinese(raw) : raw
}

function paragraphHighlightClass(paragraphIndex: number): string {
  const color = highlightedParagraphMap.value.get(paragraphIndex)
  return color ? `hl-${color}` : ''
}

function lineStyle(line: PageParagraphSlice, idx: number) {
  if (line.isTitle) {
    const titleSize = Math.round(settings.value.fontSize * 1.28)
    const nextLine = currentPage.value?.lines[idx + 1]
    return {
      fontSize: `${titleSize}px`,
      lineHeight: `${Math.round(titleSize * 1.45)}px`,
      fontWeight: '600',
      marginBottom: nextLine && !nextLine.isTitle ? `${Math.round(settings.value.paragraphSpacing * 1.4)}px` : '0px'
    }
  }
  const prevLine = idx > 0 ? currentPage.value?.lines[idx - 1] : null
  const needTopGap = line.isFirstLineOfParagraph && prevLine && !prevLine.isTitle
  return {
    fontSize: `${settings.value.fontSize}px`,
    lineHeight: `${Math.round(settings.value.fontSize * settings.value.lineHeight)}px`,
    textIndent: line.isFirstLineOfParagraph ? `${settings.value.fontSize * 2}px` : '0px',
    marginTop: needTopGap ? `${settings.value.paragraphSpacing}px` : '0px'
  }
}

function updateClock() {
  const now = new Date()
  clockText.value = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

async function updateBattery() {
  if (typeof window === 'undefined') return
  if (window.AndroidNative?.getBatteryInfo) {
    try {
      const info = JSON.parse(window.AndroidNative.getBatteryInfo()) as { level?: number; charging?: boolean }
      if (typeof info.level === 'number' && info.level >= 0) {
        batteryLevel.value = info.level
        batteryCharging.value = Boolean(info.charging)
        return
      }
    } catch {
      // ignore
    }
  }
  const nav = navigator as any
  if (typeof nav?.getBattery === 'function') {
    try {
      const b = await nav.getBattery()
      batteryLevel.value = Math.round((b.level ?? 1) * 100)
      batteryCharging.value = Boolean(b.charging)
    } catch {
      // ignore
    }
  }
}

function syncReaderStatusBar() {
  if (typeof window !== 'undefined' && window.AndroidNative?.setStatusBarDark) {
    window.AndroidNative.setStatusBarDark(Boolean(theme.value.isDark))
  }
}

function syncVolumeKeyTurn() {
  if (typeof window !== 'undefined' && window.AndroidNative?.setVolumeKeyTurn) {
    // 听书时恢复实体音量键调音量，非听书时按设置拦截音量键翻页
    const active = Boolean(settings.value.volumeKeyTurn) && !ttsActive.value
    window.AndroidNative.setVolumeKeyTurn(active)
  }
}

function updateViewport() {
  const info = uni.getSystemInfoSync()
  let topInset = 0
  let bottomInset = 0
  if (typeof window !== 'undefined' && window.AndroidNative?.getSafeInsets) {
    try {
      const insets = JSON.parse(window.AndroidNative.getSafeInsets()) as { top?: number; bottom?: number }
      topInset = insets.top || 0
      bottomInset = insets.bottom || 0
    } catch {
      // ignore
    }
  }
  const rawW = info.windowWidth || 375
  // 电脑宽屏下限制正文排版宽度为 780px，护眼且易读
  viewportWidth.value = rawW >= 768 ? Math.min(rawW - 48, 780) : rawW
  viewportHeight.value = Math.max(360, (info.windowHeight || 640) - topInset - bottomInset)
}

function handleKeydown(e: KeyboardEvent) {
  if (noteModalVisible.value || drawerVisible.value || settingsVisible.value || ttsPanelVisible.value) {
    if (e.key === 'Escape') {
      noteModalVisible.value = false
      drawerVisible.value = false
      settingsVisible.value = false
      ttsPanelVisible.value = false
    }
    return
  }
  if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
    e.preventDefault()
    toolbarVisible.value = false
    goNextPage()
  } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
    e.preventDefault()
    toolbarVisible.value = false
    goPrevPage()
  }
}

function persistProgress() {
  if (!readerStore.activeBookId) return
  bookshelfStore.updateBookProgress(
    readerStore.activeBookId,
    currentChapterIndex.value,
    currentPageIndex.value,
    overallProgress.value
  )
  // 翻页停顿 5 秒后自动静默推云端，锁屏也不丢进度
  if (autoSyncTimer) clearTimeout(autoSyncTimer)
  autoSyncTimer = setTimeout(() => {
    cloudSyncService.syncNow({ silent: true, force: true })
  }, 5000)
}

function flushReadingTime() {
  if (!readerStore.activeBookId) return
  const now = Date.now()
  const delta = Math.floor((now - lastTrackTime) / 1000)
  if (delta >= 5) {
    bookshelfStore.recordReadingSeconds(readerStore.activeBookId, Math.min(delta, 120))
    lastTrackTime = now
  }
}

onLoad(async (query) => {
  updateViewport()
  updateClock()
  updateBattery()
  clockTimer = setInterval(() => {
    updateClock()
    updateBattery()
  }, 30000)

  if (typeof window !== 'undefined') {
    prevAndroidBack = window.__onAndroidBack
    window.__onAndroidBack = () => {
      if (noteModalVisible.value) {
        noteModalVisible.value = false
        return true
      }
      if (ttsPanelVisible.value) {
        ttsPanelVisible.value = false
        return true
      }
      if (settingsVisible.value) {
        settingsVisible.value = false
        return true
      }
      if (drawerVisible.value) {
        drawerVisible.value = false
        return true
      }
      if (toolbarVisible.value) {
        toolbarVisible.value = false
        return true
      }
      goBack()
      return true
    }
    window.__onAndroidVolumeKey = (dir) => {
      toolbarVisible.value = false
      if (dir === 'next') goNextPage()
      else goPrevPage()
    }
    window.addEventListener('keydown', handleKeydown)
    window.addEventListener('resize', updateViewport)
  }

  if (!settingsStore.initialized) await settingsStore.init()
  if (!bookshelfStore.initialized) await bookshelfStore.init()
  syncReaderStatusBar()
  syncVolumeKeyTurn()

  // 读取上次保存的听书音色与语速偏好
  const savedTts = await storageService.getKV<{ engine?: 'ai' | 'system'; speakerId?: number; rate?: number }>('ttsConfig')
  if (savedTts) {
    if (savedTts.engine === 'ai' || savedTts.engine === 'system') ttsEngineMode.value = savedTts.engine
    if (typeof savedTts.speakerId === 'number') {
      ttsSpeakerId.value = savedTts.speakerId >= 3 && savedTts.speakerId <= 102 ? savedTts.speakerId : 3
    }
    if (typeof savedTts.rate === 'number') ttsRate.value = savedTts.rate
  }
  ttsEngine.setVoiceConfig(ttsEngineMode.value, ttsSpeakerId.value)
  ttsEngine.setRate(ttsRate.value)

  const bookId = query?.id ? decodeURIComponent(String(query.id)) : bookshelfStore.books[0]?.id
  if (!bookId) {
    uni.showToast({ title: '未找到书籍', icon: 'none' })
    return
  }

  await readerStore.openBook(bookId)
  const book = readerStore.activeBook
  currentChapterIndex.value = book?.currentChapterIndex || 0
  currentPageIndex.value = Math.min(book?.currentPageIndex || 0, Math.max(0, pages.value.length - 1))

  lastTrackTime = Date.now()
  readingTrackTimer = setInterval(flushReadingTime, 15000)
})

onUnmounted(() => {
  flushReadingTime()
  persistProgress()
  cloudSyncService.syncNow({ silent: true, force: true })
  ttsEngine.stop()
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeydown)
    window.removeEventListener('resize', updateViewport)
    window.__onAndroidBack = prevAndroidBack
    window.__onAndroidVolumeKey = undefined
    window.AndroidNative?.setVolumeKeyTurn?.(false)
    window.AndroidNative?.setStatusBarDark?.(false)
  }
  if (clockTimer) clearInterval(clockTimer)
  if (readingTrackTimer) clearInterval(readingTrackTimer)
  if (autoSyncTimer) clearTimeout(autoSyncTimer)
})

watch(
  () => theme.value.isDark,
  () => {
    syncReaderStatusBar()
  }
)

watch(
  () => [settings.value.volumeKeyTurn, ttsActive.value],
  () => {
    syncVolumeKeyTurn()
  }
)

watch(
  () => pages.value.length,
  (len) => {
    if (len > 0 && currentPageIndex.value >= len) {
      currentPageIndex.value = len - 1
    }
  }
)

function triggerFlipAnimation(direction: 'next' | 'prev') {
  if (settings.value.pageTurnMode === 'scroll') return
  transitionClass.value = direction === 'next' ? 'flip-next' : 'flip-prev'
  setTimeout(() => {
    transitionClass.value = ''
  }, 180)
}

async function goNextPage() {
  if (currentPageIndex.value < pages.value.length - 1) {
    currentPageIndex.value++
    triggerFlipAnimation('next')
    persistProgress()
    return
  }
  await goNextChapter()
}

async function goPrevPage() {
  if (currentPageIndex.value > 0) {
    currentPageIndex.value--
    triggerFlipAnimation('prev')
    persistProgress()
    return
  }
  if (currentChapterIndex.value > 0) {
    currentChapterIndex.value--
    await readerStore.loadChapter(currentChapterIndex.value)
    currentPageIndex.value = Math.max(0, pages.value.length - 1)
    triggerFlipAnimation('prev')
    persistProgress()
  } else {
    uni.showToast({ title: '已经是第一页了', icon: 'none' })
  }
}

async function goNextChapter() {
  if (currentChapterIndex.value >= totalChapters.value - 1) {
    uni.showToast({ title: '已经是最后一章了', icon: 'none' })
    return
  }
  currentChapterIndex.value++
  await readerStore.loadChapter(currentChapterIndex.value)
  currentPageIndex.value = 0
  scrollTop.value = scrollTop.value === 0 ? 0.1 : 0
  persistProgress()
}

async function goPrevChapter() {
  if (currentChapterIndex.value <= 0) {
    uni.showToast({ title: '已经是第一章了', icon: 'none' })
    return
  }
  currentChapterIndex.value--
  await readerStore.loadChapter(currentChapterIndex.value)
  currentPageIndex.value = 0
  scrollTop.value = scrollTop.value === 0 ? 0.1 : 0
  persistProgress()
}

function onTouchStart(e: any) {
  const t = e.touches?.[0]
  if (!t) return
  touchStartX = t.clientX
  touchStartY = t.clientY
  // 留出屏幕左右边缘 24px 给安卓系统侧滑返回手势
  ignoreEdgeSwipe = touchStartX < 24 || touchStartX > viewportWidth.value - 24
}

function onTouchEnd(e: any) {
  if (ignoreEdgeSwipe) return
  const t = e.changedTouches?.[0]
  if (!t) return
  const dx = t.clientX - touchStartX
  const dy = t.clientY - touchStartY
  if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
    toolbarVisible.value = false
    if (dx < 0) goNextPage()
    else goPrevPage()
  }
}

function onPageTap(e: any) {
  if (toolbarVisible.value) {
    toolbarVisible.value = false
    return
  }
  const tapX = e.detail?.x ?? e.touches?.[0]?.clientX ?? viewportWidth.value / 2
  const ratio = tapX / viewportWidth.value
  if (ratio < 0.3) {
    goPrevPage()
  } else if (ratio > 0.7) {
    goNextPage()
  } else {
    toolbarVisible.value = true
  }
}

function onCenterTap() {
  toolbarVisible.value = !toolbarVisible.value
}

async function onChapterSliderChange(e: any) {
  const target = Number(e?.detail?.value ?? 0)
  await jumpToChapter(target)
}

async function jumpToChapter(chapterIndex: number) {
  drawerVisible.value = false
  toolbarVisible.value = false
  currentChapterIndex.value = chapterIndex
  await readerStore.loadChapter(chapterIndex)
  currentPageIndex.value = 0
  scrollTop.value = scrollTop.value === 0 ? 0.1 : 0
  persistProgress()
}

async function jumpToBookmark(bm: Bookmark) {
  drawerVisible.value = false
  toolbarVisible.value = false
  currentChapterIndex.value = bm.chapterIndex
  await readerStore.loadChapter(bm.chapterIndex)
  currentPageIndex.value = Math.min(bm.pageIndex, Math.max(0, pages.value.length - 1))
  persistProgress()
}

async function jumpToSearchResult(res: SearchResult) {
  drawerVisible.value = false
  toolbarVisible.value = false
  currentChapterIndex.value = res.chapterIndex
  await readerStore.loadChapter(res.chapterIndex)
  const targetPageIdx = pages.value.findIndex((p) =>
    p.lines.some((l) => l.paragraphIndex === res.paragraphIndex)
  )
  currentPageIndex.value = targetPageIdx >= 0 ? targetPageIdx : 0
  persistProgress()
}

function openDrawer() {
  toolbarVisible.value = false
  drawerVisible.value = true
}

function openSettings() {
  toolbarVisible.value = false
  settingsVisible.value = true
}

function toggleNightMode() {
  if (theme.value.isDark) {
    settingsStore.updateSettings({ theme: lastLightTheme })
  } else {
    if (settings.value.theme === 'paper' || settings.value.theme === 'warm' || settings.value.theme === 'green') {
      lastLightTheme = settings.value.theme
    }
    settingsStore.updateSettings({ theme: 'dark' })
  }
}

function handleUpdateSettings(patch: Partial<ReaderSettings>) {
  settingsStore.updateSettings(patch)
}

async function handleToggleBookmark() {
  const excerpt = currentPage.value?.excerpt || currentParagraphs.value[0]?.slice(0, 60) || currentChapterTitle.value
  const added = await readerStore.toggleBookmark(
    currentChapterIndex.value,
    currentChapterTitle.value,
    currentPageIndex.value,
    excerpt
  )
  uni.showToast({ title: added ? '已添加书签' : '已取消书签', icon: 'none' })
}

function onLineLongPress(paragraphIndex: number) {
  if (paragraphIndex < 0) return
  const para = currentParagraphs.value[paragraphIndex]
  if (!para) return
  openNoteModal(paragraphIndex, para)
}

function openNoteModal(paragraphIndex: number, text: string) {
  selectedParagraphIndex.value = paragraphIndex
  selectedParagraphText.value = text
  noteInputText.value = ''
  noteModalVisible.value = true
}

async function confirmSaveNote() {
  await readerStore.addNote(
    currentChapterIndex.value,
    currentChapterTitle.value,
    selectedParagraphIndex.value,
    selectedParagraphText.value,
    noteInputText.value,
    selectedNoteColor.value
  )
  noteModalVisible.value = false
  uni.showToast({ title: '已保存划线与笔记', icon: 'none' })
}

function handleExportNotes() {
  const md = readerStore.exportNotesMarkdown()
  uni.setClipboardData({
    data: md,
    success: () => {
      uni.showToast({ title: '笔记 Markdown 已复制', icon: 'none' })
    }
  })
}

function openTtsPanel() {
  toolbarVisible.value = false
  ttsPanelVisible.value = true
}

function saveTtsPrefs() {
  ttsEngine.setVoiceConfig(ttsEngineMode.value, ttsSpeakerId.value)
  ttsEngine.setRate(ttsRate.value)
  storageService.setKV('ttsConfig', {
    engine: ttsEngineMode.value,
    speakerId: ttsSpeakerId.value,
    rate: ttsRate.value
  })
}

function handleChangeTtsVoice(engine: 'ai' | 'system', speakerId: number) {
  ttsEngineMode.value = engine
  if (speakerId >= 0) ttsSpeakerId.value = speakerId
  saveTtsPrefs()
  if (ttsActive.value) {
    startCurrentTts()
  }
}

function handleChangeTtsRate(rate: number) {
  ttsRate.value = rate
  saveTtsPrefs()
  if (ttsActive.value) {
    startCurrentTts()
  }
}

function handleChangeTtsSleep(minutes: number) {
  ttsSleepMinutes.value = minutes
  if (minutes > 0) {
    ttsEngine.setSleepTimer(minutes, () => {
      ttsActive.value = false
      uni.showToast({ title: '定时听书已自动停止', icon: 'none' })
    })
  } else {
    ttsEngine.clearSleepTimer()
  }
}

function handlePreviewTtsVoice() {
  ttsActive.value = false
  ttsEngine.speak('你好，欢迎使用清风阅读，这是当前音色的离线朗读试听效果。', {
    onError: (msg) => uni.showToast({ title: msg, icon: 'none' })
  })
}

function handleToggleTtsPlay() {
  if (ttsActive.value) {
    ttsEngine.stop()
    ttsActive.value = false
    return
  }
  ttsPanelVisible.value = false
  startCurrentTts()
}

function startCurrentTts() {
  const textToRead =
    settings.value.pageTurnMode === 'scroll'
      ? currentParagraphs.value.join('。')
      : currentPage.value?.lines.map((l) => l.text).join('') || currentParagraphs.value.join('。')

  ttsActive.value = true
  toolbarVisible.value = false
  ttsEngine.speak(textToRead, {
    onEnd: async () => {
      if (!ttsActive.value) return
      if (settings.value.pageTurnMode !== 'scroll' && currentPageIndex.value < pages.value.length - 1) {
        await goNextPage()
        startCurrentTts()
      } else if (currentChapterIndex.value < totalChapters.value - 1) {
        await goNextChapter()
        startCurrentTts()
      } else {
        ttsActive.value = false
        uni.showToast({ title: '本书已朗读完毕', icon: 'none' })
      }
    },
    onError: (msg) => {
      ttsActive.value = false
      uni.showToast({ title: msg, icon: 'none' })
    }
  })
}

function toggleTts() {
  if (ttsActive.value) {
    ttsEngine.stop()
    ttsActive.value = false
    return
  }
  startCurrentTts()
}

function goBack() {
  flushReadingTime()
  persistProgress()
  const pagesStack = getCurrentPages()
  if (pagesStack.length > 1) {
    uni.navigateBack()
  } else {
    uni.switchTab({ url: '/pages/bookshelf/index' })
  }
}
</script>

<style lang="scss" scoped>
.reader-root {
  position: relative;
  width: 100vw;
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  user-select: none;
  transition: background-color 0.2s ease, color 0.2s ease;
}

.brightness-dim {
  position: fixed;
  inset: 0;
  background: #000000;
  pointer-events: none;
  z-index: 80;
}

.reader-header {
  height: calc(var(--android-status-bar, var(--status-bar-height, 0px)) + 52rpx);
  padding: var(--android-status-bar, var(--status-bar-height, 0px)) 36rpx 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 22rpx;
  flex-shrink: 0;
}

.header-chapter {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tts-pill {
  font-size: 21rpx;
  font-weight: 600;
  margin-left: 16rpx;
}

.loading-center {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
}

.paged-reader {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.page-canvas {
  flex: 1;
  padding-top: 12rpx;
  transition: transform 0.16s ease-out, opacity 0.16s ease-out;

  &.flip-next {
    transform: translateX(-14px);
    opacity: 0.72;
  }
  &.flip-prev {
    transform: translateX(14px);
    opacity: 0.72;
  }
}

.page-line {
  word-break: break-all;

  &.hl-amber {
    background: rgba(197, 138, 75, 0.2);
  }
  &.hl-green {
    background: rgba(44, 95, 79, 0.18);
  }
  &.hl-blue {
    background: rgba(58, 110, 165, 0.18);
  }
  &.hl-rose {
    background: rgba(184, 93, 108, 0.18);
  }
}

.scroll-reader {
  flex: 1;
  min-height: 0;
}

.scroll-content {
  padding-top: 24rpx;
  padding-bottom: 80rpx;
}

.chapter-heading {
  display: block;
  font-weight: 600;
  line-height: 1.45;
}

.scroll-para {
  text-indent: 2em;
  text-align: justify;
  border-radius: 6rpx;

  &.hl-amber {
    background: rgba(197, 138, 75, 0.18);
  }
  &.hl-green {
    background: rgba(44, 95, 79, 0.16);
  }
  &.hl-blue {
    background: rgba(58, 110, 165, 0.16);
  }
  &.hl-rose {
    background: rgba(184, 93, 108, 0.16);
  }
}

.scroll-nav-row {
  margin-top: 48rpx;
  display: flex;
  gap: 24rpx;
}

.nav-pill {
  flex: 1;
  height: 76rpx;
  line-height: 76rpx;
  text-align: center;
  border: 1px solid transparent;
  border-radius: 38rpx;
  font-size: 26rpx;
}

.reader-footer {
  height: calc(52rpx + var(--android-nav-bar, env(safe-area-inset-bottom, 0px)));
  padding: 0 36rpx var(--android-nav-bar, env(safe-area-inset-bottom, 0px));
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 21rpx;
  flex-shrink: 0;
}

.footer-progress {
  font-variant-numeric: tabular-nums;
}

.footer-status {
  display: flex;
  align-items: center;
  gap: 12rpx;
}

.footer-clock {
  font-variant-numeric: tabular-nums;
}

.battery-wrap {
  display: flex;
  align-items: center;
  gap: 3rpx;
}

.battery-body {
  width: 34rpx;
  height: 18rpx;
  border: 2rpx solid currentColor;
  border-radius: 4rpx;
  padding: 2rpx;
  display: flex;
  align-items: stretch;
}

.battery-fill {
  height: 100%;
  border-radius: 2rpx;
  transition: width 0.3s ease;
}

.battery-cap {
  width: 3rpx;
  height: 8rpx;
  border-radius: 0 2rpx 2rpx 0;
}

.battery-bolt {
  font-size: 18rpx;
  line-height: 1;
  margin-left: 2rpx;
}

.top-toolbar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 100;
  padding: calc(var(--android-status-bar, var(--status-bar-height, 0px)) + 18rpx) 28rpx 18rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid transparent;
  box-shadow: 0 4rpx 20rpx rgba(0, 0, 0, 0.08);
}

.toolbar-title {
  flex: 1;
  text-align: center;
  font-size: 28rpx;
  font-weight: 600;
  padding: 0 16rpx;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tool-btn {
  font-size: 26rpx;
  padding: 8rpx 10rpx;
  flex-shrink: 0;
}

.bottom-toolbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 100;
  padding: 20rpx 28rpx calc(22rpx + var(--android-nav-bar, env(safe-area-inset-bottom, 0px)));
  border-top: 1px solid transparent;
  box-shadow: 0 -6rpx 24rpx rgba(0, 0, 0, 0.1);
}

.chapter-slider-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin-bottom: 18rpx;
}

.chapter-step {
  font-size: 24rpx;
  padding: 6rpx 10rpx;
  flex-shrink: 0;
}

.chapter-slider {
  flex: 1;
  margin: 0;
}

.bottom-actions {
  display: flex;
  justify-content: space-around;
}

.action-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6rpx;
  padding: 6rpx 20rpx;
}

.action-icon {
  font-size: 32rpx;
  line-height: 1.2;
}

.action-label {
  font-size: 22rpx;
}

.note-mask {
  position: fixed;
  inset: 0;
  z-index: 140;
  background: rgba(0, 0, 0, 0.48);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 36rpx;
}

.note-card {
  width: 100%;
  max-width: 600rpx;
  border-radius: 28rpx;
  padding: 32rpx;
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}

.note-modal-title {
  font-size: 30rpx;
  font-weight: 600;
}

.note-quote-preview {
  padding: 18rpx;
  border-radius: 14rpx;
  font-size: 24rpx;
  line-height: 1.5;
  max-height: 180rpx;
  overflow: hidden;
}

.color-row {
  display: flex;
  gap: 20rpx;
}

.color-dot {
  width: 44rpx;
  height: 44rpx;
  border-radius: 50%;
  border: 4rpx solid transparent;

  &.active {
    border-color: #1f2322;
    transform: scale(1.1);
  }
}

.note-textarea {
  width: 100%;
  height: 160rpx;
  padding: 18rpx;
  border-radius: 16rpx;
  font-size: 26rpx;
}

.note-footer {
  display: flex;
  justify-content: flex-end;
  gap: 16rpx;
}

.note-btn {
  padding: 14rpx 32rpx;
  border-radius: 20rpx;
  font-size: 26rpx;

  &.cancel {
    background: rgba(128, 128, 128, 0.16);
  }
  &.save {
    color: #ffffff;
  }
}

/* 电脑宽屏阅读器居中护眼排版 */
@media (min-width: 768px) {
  .reader-header,
  .paged-reader,
  .scroll-content,
  .reader-footer {
    width: 100%;
    max-width: 780px;
    margin-left: auto;
    margin-right: auto;
  }

  .reader-header {
    height: 44px;
    padding: 0 22px;
    font-size: 13px;
  }

  .reader-footer {
    height: 40px;
    padding: 0 22px;
    font-size: 12px;
  }

  .bottom-toolbar {
    max-width: 640px;
    left: 50%;
    right: auto;
    bottom: 18px;
    transform: translateX(-50%);
    border-radius: 18px;
    border: 1px solid rgba(0, 0, 0, 0.08);
    padding: 14px 22px;
  }
}
</style>
