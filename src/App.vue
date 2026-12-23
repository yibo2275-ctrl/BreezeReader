<script setup lang="ts">
import { onLaunch, onShow, onHide } from '@dcloudio/uni-app'
import { useSettingsStore } from '@/stores/settings'
import { useBookshelfStore } from '@/stores/bookshelf'

function syncAndroidInsets() {
  if (typeof window === 'undefined' || !window.AndroidNative?.getSafeInsets) return
  try {
    const data = JSON.parse(window.AndroidNative.getSafeInsets()) as { top?: number; bottom?: number }
    if (typeof data.top === 'number') {
      document.documentElement.style.setProperty('--android-status-bar', `${data.top}px`)
    }
    if (typeof data.bottom === 'number') {
      document.documentElement.style.setProperty('--android-nav-bar', `${data.bottom}px`)
    }
  } catch {
    // ignore
  }
}

function registerDefaultAndroidBack() {
  if (typeof window === 'undefined') return
  window.__onAndroidBack = () => {
    const pages = getCurrentPages()
    const current = pages[pages.length - 1]
    const route = current?.route || ''

    // 非首页 Tab 时，侧滑返回先切回「书架」
    if (route === 'pages/stats/index' || route === 'pages/settings/index') {
      uni.switchTab({ url: '/pages/bookshelf/index' })
      return true
    }
    // 子页面栈深度 > 1 时，执行正常返回
    if (pages.length > 1) {
      uni.navigateBack()
      return true
    }
    // 已在书架首页，交由系统退到桌面
    return false
  }
}

onLaunch(async () => {
  syncAndroidInsets()
  registerDefaultAndroidBack()
  const settingsStore = useSettingsStore()
  const bookshelfStore = useBookshelfStore()
  await settingsStore.init()
  await bookshelfStore.init()
})

onShow(() => {
  syncAndroidInsets()
})

onHide(() => {
  // App backgrounded
})
</script>

<style lang="scss">
:root {
  --android-status-bar: 0px;
  --android-nav-bar: 0px;
}

page {
  background-color: #FFFFFF;
  color: #222222;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
  box-sizing: border-box;
}

view,
text,
scroll-view,
input,
textarea {
  box-sizing: border-box;
}

/* 适配安卓全面屏底部手势导航小白条 */
.uni-tabbar {
  padding-bottom: var(--android-nav-bar, env(safe-area-inset-bottom, 0px)) !important;
  box-sizing: content-box !important;
}
</style>
