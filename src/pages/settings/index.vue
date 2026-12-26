<template>
  <view class="mine-page">
    <!-- 顶部暖杏渐变个人区（还原参考图 2 头部） -->
    <view class="profile-header">
      <view class="header-top-row">
        <view class="top-spacer" />
        <view class="top-action-btn" @tap="exportBackup" title="导出备份">
          <view class="ico-backup" />
        </view>
      </view>

      <!-- 头像 + 昵称 + 阅读等级 + 时长 -->
      <view class="user-row">
        <view class="avatar-circle" @tap="openEditName">
          <text class="avatar-char">{{ avatarChar }}</text>
        </view>
        <view class="user-meta">
          <view class="name-line" @tap="openEditName">
            <text class="user-name">{{ readerName }}</text>
            <text class="lv-badge">LV{{ readerLevel }}</text>
          </view>
          <view class="duration-line" @tap="goStats">
            <text class="duration-text">
              累计读{{ totalHoursText }} | 今日读{{ todayMinutes }}分钟
            </text>
            <text class="duration-arrow">›</text>
          </view>
        </view>
      </view>

      <!-- 三栏数据概览（还原参考图 2 的三等分竖线布局） -->
      <view class="summary-strip">
        <view class="summary-col" @tap="goBookshelf">
          <text class="summary-num">{{ bookshelfStore.books.length }}</text>
          <text class="summary-label">我的书籍</text>
        </view>
        <view class="summary-divider" />
        <view class="summary-col" @tap="goStats">
          <text class="summary-num">{{ bookshelfStore.allNotes.length }}</text>
          <text class="summary-label">想法/书摘</text>
        </view>
        <view class="summary-divider" />
        <view class="summary-col" @tap="goBookshelf">
          <text class="summary-num">{{ bookshelfStore.groups.length }}</text>
          <text class="summary-label">我的书单</text>
        </view>
      </view>

      <!-- 悬浮白底圆角卡片（参考图 2 的目标/打卡卡片） -->
      <view class="goal-card">
        <view class="goal-metrics">
          <view class="goal-col">
            <text class="goal-val">{{ todayMinutes }}</text>
            <text class="goal-lbl">今日已读(分)</text>
          </view>
          <view class="goal-col">
            <text class="goal-val">{{ settings.dailyGoalMinutes }}</text>
            <text class="goal-lbl">每日目标(分)</text>
          </view>
        </view>
        <view class="goal-cta" @tap="continueReading">
          {{ recentBook ? '去阅读' : '逛书架' }}
        </view>
      </view>
    </view>

    <!-- 分组 1：阅读偏好 -->
    <view class="menu-group">
      <view class="menu-row">
        <view class="row-left">
          <view class="menu-ico ico-coral">目</view>
          <view class="row-text">
            <text class="row-name">每日阅读目标</text>
          </view>
        </view>
        <view class="row-right">
          <view class="stepper">
            <view class="step-btn" @tap="changeGoal(-10)">-</view>
            <text class="step-val">{{ settings.dailyGoalMinutes }}分</text>
            <view class="step-btn" @tap="changeGoal(10)">+</view>
          </view>
        </view>
      </view>

      <view class="menu-row">
        <view class="row-left">
          <view class="menu-ico ico-rose">亮</view>
          <view class="row-text">
            <text class="row-name">阅读时保持屏幕常亮</text>
            <text class="row-sub">防止阅读中自动息屏</text>
          </view>
        </view>
        <switch
          :checked="settings.keepScreenOn"
          color="#E2524C"
          style="transform: scale(0.82)"
          @change="(e: any) => settingsStore.updateSettings({ keepScreenOn: e.detail.value })"
        />
      </view>

      <view class="menu-row">
        <view class="row-left">
          <view class="menu-ico ico-amber">键</view>
          <view class="row-text">
            <text class="row-name">音量键翻页</text>
            <text class="row-sub">App 端支持实体音量键翻页</text>
          </view>
        </view>
        <switch
          :checked="settings.volumeKeyTurn"
          color="#E2524C"
          style="transform: scale(0.82)"
          @change="(e: any) => settingsStore.updateSettings({ volumeKeyTurn: e.detail.value })"
        />
      </view>

      <view class="menu-row">
        <view class="row-left">
          <view class="menu-ico ico-gold">繁</view>
          <view class="row-text">
            <text class="row-name">繁体中文显示</text>
            <text class="row-sub">正文实时简繁转换</text>
          </view>
        </view>
        <switch
          :checked="settings.traditionalChinese"
          color="#E2524C"
          style="transform: scale(0.82)"
          @change="(e: any) => settingsStore.updateSettings({ traditionalChinese: e.detail.value })"
        />
      </view>
    </view>

    <!-- 分组 2：记录与数据 -->
    <view class="menu-group">
      <view class="menu-row clickable" @tap="goStats">
        <view class="row-left">
          <view class="menu-ico ico-green">记</view>
          <text class="row-name">阅读统计与书摘</text>
        </view>
        <view class="row-right">
          <text class="row-hint">连续 {{ bookshelfStore.readingStreakDays }} 天</text>
          <text class="row-arrow">›</text>
        </view>
      </view>

      <view class="menu-row clickable" @tap="openSyncModal">
        <view class="row-left">
          <view class="menu-ico ico-cloud">云</view>
          <view class="row-text">
            <text class="row-name">云端同步（手机 / 网页）</text>
            <text class="row-sub">
              {{ syncProgressText || (syncEmail ? `已连接 ${syncEmail}` : '登录风序曲站长账号，跨端同步阅读进度') }}
            </text>
          </view>
        </view>
        <view class="row-right">
          <view class="pill-btn" @tap.stop="handleQuickSync">
            {{ syncing ? '同步中' : syncEmail ? '同步' : '登录' }}
          </view>
          <text class="row-arrow">›</text>
        </view>
      </view>

      <view class="menu-row clickable" @tap="exportBackup">
        <view class="row-left">
          <view class="menu-ico ico-blue">备</view>
          <text class="row-name">导出数据备份</text>
        </view>
        <view class="row-right">
          <view class="pill-btn">导出</view>
          <text class="row-arrow">›</text>
        </view>
      </view>

      <view class="menu-row clickable" @tap="importBackup">
        <view class="row-left">
          <view class="menu-ico ico-sky">复</view>
          <text class="row-name">从 JSON 备份恢复</text>
        </view>
        <view class="row-right">
          <text class="row-hint">书签/笔记/进度</text>
          <text class="row-arrow">›</text>
        </view>
      </view>
    </view>

    <!-- 分组 3：重置与关于 -->
    <view class="menu-group">
      <view class="menu-row clickable" @tap="resetReaderSettings">
        <view class="row-left">
          <view class="menu-ico ico-indigo">排</view>
          <text class="row-name">恢复默认排版设置</text>
        </view>
        <view class="row-right">
          <text class="row-arrow">›</text>
        </view>
      </view>

      <view class="menu-row clickable" @tap="showAbout">
        <view class="row-left">
          <view class="menu-ico ico-cyan">关</view>
          <text class="row-name">关于清风阅读</text>
        </view>
        <view class="row-right">
          <text class="row-hint">v1.2.4</text>
          <text class="row-arrow">›</text>
        </view>
      </view>
    </view>

    <!-- 修改昵称弹窗 -->
    <view v-if="showNameModal" class="modal-mask" @tap="showNameModal = false">
      <view class="modal-card" @tap.stop>
        <text class="modal-title">修改阅读昵称</text>
        <input v-model="editingName" class="modal-input" maxlength="16" placeholder="输入你的昵称" focus />
        <view class="modal-footer">
          <view class="modal-btn cancel" @tap="showNameModal = false">取消</view>
          <view class="modal-btn primary" @tap="saveName">保存</view>
        </view>
      </view>
    </view>

    <!-- 云端同步登录与管理弹窗 -->
    <view v-if="showSyncModal" class="modal-mask" @tap="showSyncModal = false">
      <view class="modal-card" @tap.stop>
        <text class="modal-title">云端进度同步</text>
        <template v-if="syncEmail">
          <text class="sync-status-line">当前账号：{{ syncEmail }}</text>
          <text class="sync-status-line">服务器：{{ syncServerUrl }}</text>
          <text class="sync-status-line">上次同步：{{ lastSyncText }}</text>
          <view class="modal-footer">
            <view v-if="!isEmbeddedWeb" class="modal-btn cancel" @tap="handleSyncLogout">退出登录</view>
            <view class="modal-btn primary" @tap="handleManualSync">
              {{ syncing ? '同步中…' : '立即同步' }}
            </view>
          </view>
        </template>
        <template v-else>
          <input v-model="syncServerUrl" class="modal-input" placeholder="服务器地址（如 https://windprologue.com）" />
          <input v-model="loginEmail" class="modal-input" placeholder="风序曲站长邮箱" />
          <input v-model="loginPassword" class="modal-input" password placeholder="账号密码" />
          <view class="modal-footer">
            <view class="modal-btn cancel" @tap="showSyncModal = false">取消</view>
            <view class="modal-btn primary" @tap="handleSyncLogin">
              {{ loggingIn ? '验证中…' : '登录并同步' }}
            </view>
          </view>
        </template>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useSettingsStore } from '@/stores/settings'
import { useBookshelfStore } from '@/stores/bookshelf'
import { storageService, type BackupPayload } from '@/core/storage'
import { cloudSyncService } from '@/core/sync'

const settingsStore = useSettingsStore()
const bookshelfStore = useBookshelfStore()
const settings = computed(() => settingsStore.settings)

const readerName = ref('清风读者')
const showNameModal = ref(false)
const editingName = ref('')

const isEmbeddedWeb = cloudSyncService.isEmbeddedWebsiteMode()
const showSyncModal = ref(false)
const loggingIn = ref(false)
const syncing = ref(false)
const syncProgressText = ref('')
const syncServerUrl = ref('https://windprologue.com')
const syncEmail = ref('')
const syncLastAt = ref(0)
const loginEmail = ref('')
const loginPassword = ref('')

const lastSyncText = computed(() => {
  if (!syncLastAt.value) return '尚未同步'
  const d = new Date(syncLastAt.value)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
})

async function refreshSyncState() {
  if (isEmbeddedWeb) {
    await cloudSyncService.checkEmbeddedSession()
  }
  const cfg = await cloudSyncService.getConfig()
  syncServerUrl.value = cfg.serverUrl
  syncEmail.value = cfg.email
  syncLastAt.value = cfg.lastSyncAt
}

onShow(async () => {
  if (!bookshelfStore.initialized) {
    await bookshelfStore.init()
  }
  const savedName = await storageService.getKV<string>('readerName')
  if (savedName) readerName.value = savedName
  await refreshSyncState()
})

const avatarChar = computed(() => (readerName.value.trim().slice(0, 1) || '风'))

const todayMinutes = computed(() => Math.floor(bookshelfStore.todayStat.seconds / 60))

const totalHoursText = computed(() => {
  const sec = bookshelfStore.totalReadingSeconds
  if (sec < 3600) return `${Math.floor(sec / 60)}分钟`
  return `${(sec / 3600).toFixed(1)}小时`
})

const readerLevel = computed(() => {
  const hours = bookshelfStore.totalReadingSeconds / 3600
  return Math.max(1, Math.floor(hours / 5) + 1)
})

const recentBook = computed(() => {
  const readBooks = bookshelfStore.books.filter((b) => b.lastReadAt > 0)
  if (readBooks.length === 0) return bookshelfStore.books[0] || null
  return [...readBooks].sort((a, b) => b.lastReadAt - a.lastReadAt)[0]
})

function openEditName() {
  editingName.value = readerName.value
  showNameModal.value = true
}

async function saveName() {
  const trimmed = editingName.value.trim()
  if (!trimmed) return
  readerName.value = trimmed
  await storageService.setKV('readerName', trimmed)
  showNameModal.value = false
}

function goStats() {
  uni.switchTab({ url: '/pages/stats/index' })
}

function goBookshelf() {
  uni.switchTab({ url: '/pages/bookshelf/index' })
}

function continueReading() {
  if (recentBook.value) {
    uni.navigateTo({ url: `/pages/reader/index?id=${encodeURIComponent(recentBook.value.id)}` })
  } else {
    goBookshelf()
  }
}

function changeGoal(delta: number) {
  const next = Math.max(10, Math.min(240, settings.value.dailyGoalMinutes + delta))
  settingsStore.updateSettings({ dailyGoalMinutes: next })
}

async function exportBackup() {
  const payload = await storageService.exportBackup()
  const jsonStr = JSON.stringify(payload, null, 2)

  // #ifdef H5
  const blob = new Blob([jsonStr], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `wind-reader-backup-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
  uni.showToast({ title: '备份文件已下载', icon: 'success' })
  // #endif

  // #ifndef H5
  uni.setClipboardData({
    data: jsonStr,
    success: () => {
      uni.showToast({ title: '备份 JSON 已复制到剪贴板', icon: 'none' })
    }
  })
  // #endif
}

function importBackup() {
  // #ifdef H5
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json,application/json'
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const payload = JSON.parse(text) as BackupPayload
      await storageService.importBackup(payload)
      await settingsStore.init()
      bookshelfStore.initialized = false
      await bookshelfStore.init()
      uni.showToast({ title: '备份已恢复', icon: 'success' })
    } catch {
      uni.showToast({ title: '备份文件格式无效', icon: 'none' })
    }
  }
  input.click()
  // #endif

  // #ifndef H5
  uni.showToast({ title: '请在 H5 端或通过系统文件选择 JSON 备份', icon: 'none' })
  // #endif
}

function resetReaderSettings() {
  uni.showModal({
    title: '重置排版设置',
    content: '确定将字号、行距与主题恢复为默认值吗？',
    confirmColor: '#E2524C',
    success: async (res) => {
      if (res.confirm) {
        await settingsStore.resetSettings()
        uni.showToast({ title: '已恢复默认设置', icon: 'none' })
      }
    }
  })
}

function openSyncModal() {
  loginPassword.value = ''
  showSyncModal.value = true
}

async function handleQuickSync() {
  if (!syncEmail.value && !isEmbeddedWeb) {
    openSyncModal()
    return
  }
  await handleManualSync()
}

async function handleSyncLogin() {
  if (loggingIn.value) return
  if (!loginEmail.value.trim() || !loginPassword.value) {
    uni.showToast({ title: '请填写邮箱和密码', icon: 'none' })
    return
  }
  loggingIn.value = true
  try {
    await cloudSyncService.login(syncServerUrl.value, loginEmail.value, loginPassword.value)
    await refreshSyncState()
    showSyncModal.value = false
    uni.showToast({ title: '登录成功，正在同步书库…', icon: 'none' })
    loggingIn.value = false
    // 登录成功后在后台异步同步，不阻塞登录弹窗
    handleManualSync()
  } catch (err: any) {
    loggingIn.value = false
    uni.showToast({ title: err?.message || '登录失败', icon: 'none' })
  }
}

async function handleManualSync() {
  if (syncing.value) return
  syncing.value = true
  cloudSyncService.setProgressListener((msg) => {
    syncProgressText.value = msg
  })
  try {
    const res = await cloudSyncService.syncNow({ force: true })
    await refreshSyncState()
    if (res.ok) {
      await settingsStore.init()
      bookshelfStore.initialized = false
      await bookshelfStore.init()
      const savedName = await storageService.getKV<string>('readerName')
      if (savedName) readerName.value = savedName
      uni.showToast({ title: '云端同步成功', icon: 'success' })
    } else {
      uni.showToast({ title: res.error || '同步失败', icon: 'none' })
    }
  } finally {
    syncing.value = false
    syncProgressText.value = ''
    cloudSyncService.setProgressListener(null)
  }
}

async function handleSyncLogout() {
  await cloudSyncService.logout()
  await refreshSyncState()
  showSyncModal.value = false
  uni.showToast({ title: '已退出云端同步', icon: 'none' })
}

function showAbout() {
  uni.showModal({
    title: '关于清风阅读',
    content:
      '版本：v1.2.4\n支持格式：TXT（自动识别 UTF-8 / GBK / GB18030）、EPUB\n数据存储：本地离线存储 + 私人云端全量书库与进度同步，内置 Kokoro v1.1 离线 AI 语音朗读。',
    showCancel: false,
    confirmColor: '#E2524C'
  })
}
</script>

<style lang="scss" scoped>
.mine-page {
  min-height: 100vh;
  background: #f6f6f6;
  padding-bottom: 140rpx;
}

/* 顶部暖杏渐变个人区（还原参考图 2） */
.profile-header {
  background: linear-gradient(180deg, #faf0e6 0%, #fcf8f4 55%, #f6f6f6 100%);
  padding: calc(var(--android-status-bar, var(--status-bar-height, 0px)) + 20rpx) 32rpx 28rpx;
}

.header-top-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 60rpx;
}

.top-spacer {
  flex: 1;
}

.top-action-btn {
  width: 56rpx;
  height: 56rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 极简线性下载/备份图标 */
.ico-backup {
  position: relative;
  width: 34rpx;
  height: 30rpx;
  border: 3rpx solid #222222;
  border-top: none;
  border-radius: 0 0 8rpx 8rpx;

  &::before {
    content: '';
    position: absolute;
    left: 50%;
    top: -10rpx;
    width: 3rpx;
    height: 20rpx;
    background: #222222;
    transform: translateX(-50%);
  }

  &::after {
    content: '';
    position: absolute;
    left: 50%;
    top: 2rpx;
    width: 12rpx;
    height: 12rpx;
    border-right: 3rpx solid #222222;
    border-bottom: 3rpx solid #222222;
    transform: translateX(-50%) rotate(45deg);
  }
}

.user-row {
  display: flex;
  align-items: center;
  gap: 28rpx;
  margin-top: 12rpx;
  margin-bottom: 38rpx;
}

.avatar-circle {
  width: 116rpx;
  height: 116rpx;
  border-radius: 50%;
  background: linear-gradient(135deg, #f3e4d4 0%, #e7d0bc 100%);
  border: 4rpx solid #ffffff;
  box-shadow: 0 8rpx 20rpx rgba(0, 0, 0, 0.08);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.avatar-char {
  font-size: 46rpx;
  font-weight: 700;
  color: #8c5a3c;
}

.user-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.name-line {
  display: flex;
  align-items: center;
  gap: 14rpx;
}

.user-name {
  font-size: 38rpx;
  font-weight: 700;
  color: #222222;
}

.lv-badge {
  font-size: 20rpx;
  font-weight: 600;
  color: #5b9bd5;
  border: 1px solid #9ec5e8;
  background: rgba(91, 155, 213, 0.08);
  padding: 2rpx 14rpx;
  border-radius: 20rpx;
}

.duration-line {
  display: flex;
  align-items: center;
  gap: 8rpx;
}

.duration-text {
  font-size: 25rpx;
  color: #8c8c8c;
}

.duration-arrow {
  font-size: 28rpx;
  color: #b0b0b0;
}

/* 三栏数据概览 */
.summary-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12rpx;
  margin-bottom: 34rpx;
}

.summary-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8rpx;
}

.summary-num {
  font-size: 40rpx;
  font-weight: 700;
  color: #222222;
  line-height: 1.1;
}

.summary-label {
  font-size: 23rpx;
  color: #999999;
}

.summary-divider {
  width: 1px;
  height: 44rpx;
  background: rgba(0, 0, 0, 0.08);
}

/* 悬浮白底目标卡片（还原参考图 2 中间白卡片） */
.goal-card {
  background: #ffffff;
  border-radius: 24rpx;
  padding: 32rpx 34rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  box-shadow: 0 8rpx 26rpx rgba(0, 0, 0, 0.045);
}

.goal-metrics {
  display: flex;
  align-items: center;
  gap: 56rpx;
}

.goal-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8rpx;
}

.goal-val {
  font-size: 36rpx;
  font-weight: 700;
  color: #222222;
}

.goal-lbl {
  font-size: 22rpx;
  color: #999999;
}

.goal-cta {
  padding: 16rpx 40rpx;
  border-radius: 36rpx;
  background: linear-gradient(135deg, #ed6c65 0%, #e2524c 100%);
  color: #ffffff;
  font-size: 26rpx;
  font-weight: 600;
  box-shadow: 0 6rpx 16rpx rgba(226, 82, 76, 0.25);
}

/* 分组白底列表（还原参考图 2 底部菜单结构） */
.menu-group {
  background: #ffffff;
  margin-bottom: 18rpx;
  padding: 0 32rpx;
}

.menu-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 108rpx;
  padding: 20rpx 0;
  border-top: 1px solid #f4f4f4;

  &:first-child {
    border-top: none;
  }

  &.clickable:active {
    opacity: 0.72;
  }
}

.row-left {
  display: flex;
  align-items: center;
  gap: 22rpx;
  flex: 1;
  min-width: 0;
}

.menu-ico {
  width: 48rpx;
  height: 48rpx;
  border-radius: 14rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 23rpx;
  font-weight: 700;
  color: #ffffff;
  flex-shrink: 0;

  &.ico-coral {
    background: linear-gradient(135deg, #f0766e 0%, #e2524c 100%);
  }
  &.ico-rose {
    background: linear-gradient(135deg, #f27b8c 0%, #e0566b 100%);
  }
  &.ico-amber {
    background: linear-gradient(135deg, #f5b961 0%, #e39533 100%);
  }
  &.ico-gold {
    background: linear-gradient(135deg, #d9b27c 0%, #b88a4d 100%);
  }
  &.ico-green {
    background: linear-gradient(135deg, #88d157 0%, #64b835 100%);
  }
  &.ico-blue {
    background: linear-gradient(135deg, #6bb1f7 0%, #428fe3 100%);
  }
  &.ico-sky {
    background: linear-gradient(135deg, #66c7f4 0%, #3ca6e0 100%);
  }
  &.ico-indigo {
    background: linear-gradient(135deg, #8a9cf5 0%, #6378e3 100%);
  }
  &.ico-cyan {
    background: linear-gradient(135deg, #5cc5db 0%, #37a4bc 100%);
  }
  &.ico-cloud {
    background: linear-gradient(135deg, #59a9f8 0%, #387fe6 100%);
  }
}

.row-text {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}

.row-name {
  font-size: 30rpx;
  color: #222222;
  font-weight: 400;
}

.row-sub {
  font-size: 22rpx;
  color: #999999;
}

.row-right {
  display: flex;
  align-items: center;
  gap: 12rpx;
  flex-shrink: 0;
}

.row-hint {
  font-size: 24rpx;
  color: #999999;
}

.pill-btn {
  padding: 6rpx 24rpx;
  border-radius: 24rpx;
  border: 1px solid #d9d9d9;
  font-size: 23rpx;
  color: #666666;
}

.row-arrow {
  font-size: 34rpx;
  color: #cccccc;
  line-height: 1;
}

.stepper {
  display: flex;
  align-items: center;
  gap: 14rpx;
}

.step-btn {
  width: 48rpx;
  height: 48rpx;
  line-height: 44rpx;
  text-align: center;
  border-radius: 50%;
  background: #f4f4f4;
  color: #333333;
  font-size: 28rpx;
  font-weight: 600;
}

.step-val {
  min-width: 72rpx;
  text-align: center;
  font-size: 26rpx;
  font-weight: 600;
  color: #e2524c;
}

/* 修改昵称弹窗 */
.modal-mask {
  position: fixed;
  inset: 0;
  z-index: 150;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40rpx;
}

.modal-card {
  width: 100%;
  max-width: 560rpx;
  background: #ffffff;
  border-radius: 24rpx;
  padding: 36rpx 32rpx;
  display: flex;
  flex-direction: column;
  gap: 24rpx;
}

.modal-title {
  font-size: 32rpx;
  font-weight: 600;
  color: #222222;
}

.modal-input {
  height: 80rpx;
  padding: 0 24rpx;
  border-radius: 14rpx;
  background: #f6f6f6;
  font-size: 28rpx;
}

.sync-status-line {
  font-size: 25rpx;
  color: #666666;
  line-height: 1.5;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 18rpx;
}

.modal-btn {
  padding: 14rpx 34rpx;
  border-radius: 20rpx;
  font-size: 26rpx;

  &.cancel {
    background: #f2f2f2;
    color: #666666;
  }

  &.primary {
    background: #e2524c;
    color: #ffffff;
  }
}

@media (min-width: 768px) {
  .mine-page {
    padding-bottom: 100px;
  }

  .profile-header {
    padding: 24px 32px 24px;
  }

  .header-top-row,
  .user-row,
  .summary-strip,
  .goal-card,
  .menu-group {
    max-width: 740px;
    margin-left: auto;
    margin-right: auto;
  }

  .avatar-circle {
    width: 66px;
    height: 66px;
  }

  .avatar-char {
    font-size: 26px;
  }

  .user-name {
    font-size: 22px;
  }

  .duration-text {
    font-size: 13px;
  }

  .summary-num {
    font-size: 24px;
  }

  .summary-label {
    font-size: 13px;
  }

  .goal-card {
    border-radius: 16px;
    padding: 20px 26px;
  }

  .goal-val {
    font-size: 22px;
  }

  .goal-lbl {
    font-size: 12px;
  }

  .goal-cta {
    padding: 9px 26px;
    font-size: 14px;
    cursor: pointer;
  }

  .menu-group {
    border-radius: 16px;
    margin-bottom: 14px;
    padding: 0 24px;
  }

  .menu-row {
    min-height: 60px;
    padding: 12px 0;
  }

  .menu-ico {
    width: 30px;
    height: 30px;
    border-radius: 9px;
    font-size: 14px;
  }

  .row-name {
    font-size: 15px;
  }

  .row-sub,
  .row-hint {
    font-size: 12px;
  }
}
</style>
