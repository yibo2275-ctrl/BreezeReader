<template>
  <view class="shelf-page" @tap="showMoreMenu = false">
    <!-- 顶部暖杏渐变头 -->
    <view class="header-bg">
      <!-- 顶部极简导航栏 -->
      <view class="top-bar">
        <view class="week-stat" @tap="goStats">
          <text class="week-label">本周已读</text>
          <text class="week-num">{{ weeklyMinutes }}</text>
          <text class="week-label">分钟</text>
        </view>

        <view class="top-icons">
          <!-- 时钟：阅读记录 -->
          <view class="icon-btn" @tap.stop="goStats" title="阅读记录">
            <view class="ico-clock" />
          </view>
          <!-- 放大镜：搜索 -->
          <view class="icon-btn" @tap.stop="toggleSearch" title="搜索书籍">
            <view class="ico-search" />
          </view>
          <!-- 更多菜单 -->
          <view class="icon-btn" @tap.stop="showMoreMenu = !showMoreMenu" title="更多操作">
            <view class="ico-more">
              <view class="dot" />
              <view class="dot" />
              <view class="dot" />
            </view>
          </view>
        </view>
      </view>

      <!-- 更多操作浮层菜单 -->
      <view v-if="showMoreMenu" class="more-popover" @tap.stop>
        <view class="pop-item" @tap="handleMenuAction('import')">
          <text class="pop-dot red" />
          <text class="pop-text">导入本地电子书</text>
        </view>
        <view class="pop-item" @tap="handleMenuAction('view')">
          <text class="pop-dot" />
          <text class="pop-text">{{ viewMode === 'grid' ? '切换列表视图' : '切换宫格视图' }}</text>
        </view>
        <view class="pop-item" @tap="handleMenuAction('sort')">
          <text class="pop-dot" />
          <text class="pop-text">排序：{{ sortLabel }}</text>
        </view>
        <view class="pop-item" @tap="handleMenuAction('group')">
          <text class="pop-dot" />
          <text class="pop-text">新建书架分组</text>
        </view>
        <view class="pop-item" @tap="handleMenuAction('manage')">
          <text class="pop-dot" />
          <text class="pop-text">{{ manageMode ? '退出管理模式' : '批量管理书架' }}</text>
        </view>
      </view>

      <!-- 展开搜索框 -->
      <view v-if="showSearch" class="search-wrap" @tap.stop>
        <input
          v-model="searchKeyword"
          class="search-input"
          placeholder="搜索书名或作者…"
          confirm-type="search"
          focus
        />
        <text v-if="searchKeyword" class="clear-btn" @tap="searchKeyword = ''">清空</text>
        <text class="cancel-btn" @tap="closeSearch">取消</text>
      </view>

      <!-- 参考图 1 顶部纯白双层悬浮卡片（最近在读 + 快捷导入栏） -->
      <view v-if="!manageMode && !searchKeyword" class="hero-card">
        <view v-if="recentBook" class="hero-top" @tap="openBook(recentBook.id)">
          <BookCover :book="recentBook" square />
          <view class="hero-info">
            <text class="hero-title">{{ recentBook.title }}</text>
            <text class="hero-sub">
              {{ recentBook.author }} · {{ recentBook.progress > 0 ? `已读 ${recentBook.progress.toFixed(1)}%` : '点击开始阅读' }}
            </text>
          </view>
        </view>
        <view v-else class="hero-top" @tap="triggerImport">
          <view class="hero-placeholder">
            <text class="hero-ph-text">清风</text>
          </view>
          <view class="hero-info">
            <text class="hero-title">开始你的离线阅读</text>
            <text class="hero-sub">支持本地 TXT / EPUB 电子书导入</text>
          </view>
        </view>

        <view class="hero-divider" />

        <view class="hero-bottom">
          <text class="hero-tip">
            {{ recentBook ? `共收藏 ${bookshelfStore.books.length} 本本地书籍` : '无广告 · 100% 本地离线存储' }}
          </text>
          <view class="hero-action" @tap.stop="triggerImport">
            <view class="action-badge">+</view>
            <text class="action-text">导入</text>
          </view>
        </view>
      </view>
    </view>

    <!-- 分组筛选条（有自定义分组时显示，清爽不抢眼） -->
    <view v-if="bookshelfStore.groups.length > 0" class="group-bar">
      <scroll-view scroll-x class="group-scroll" :show-scrollbar="false">
        <view class="group-list">
          <view
            class="group-chip"
            :class="{ active: activeGroupId === 'all' }"
            @tap="activeGroupId = 'all'"
          >
            全部 ({{ bookshelfStore.books.length }})
          </view>
          <view
            v-for="g in bookshelfStore.groups"
            :key="g.id"
            class="group-chip"
            :class="{ active: activeGroupId === g.id }"
            @tap="activeGroupId = g.id"
            @longpress="confirmDeleteGroup(g.id, g.name)"
          >
            {{ g.name }}
          </view>
        </view>
      </scroll-view>
    </view>

    <!-- 书架主体 -->
    <view class="shelf-body">
      <view v-if="displayedBooks.length === 0" class="empty-shelf">
        <text class="empty-title">{{ searchKeyword ? '没有找到相关书籍' : '书架空空如也' }}</text>
        <text class="empty-sub">
          {{ searchKeyword ? '换个关键词试试吧' : '点击上方「导入」添加本地 TXT 或 EPUB 电子书' }}
        </text>
        <view v-if="!searchKeyword" class="empty-btn" @tap="triggerImport">导入本地电子书</view>
      </view>

      <!-- 3 列极简宫格视图（还原参考图 1） -->
      <view v-else-if="viewMode === 'grid'" class="book-grid">
        <view
          v-for="book in displayedBooks"
          :key="book.id"
          class="grid-item"
          @tap="onBookTap(book)"
          @longpress="onBookLongPress(book)"
        >
          <view class="cover-wrap">
            <BookCover :book="book" />
            <view v-if="manageMode" class="select-overlay" :class="{ selected: selectedIds.has(book.id) }">
              <text class="check-mark">{{ selectedIds.has(book.id) ? '✓' : '' }}</text>
            </view>
          </view>
          <text class="grid-title">{{ book.title }}</text>
          <text class="grid-sub">
            {{ book.progress > 0 ? `已读${book.progress.toFixed(1)}%` : '未读' }}
          </text>
        </view>
      </view>

      <!-- 列表视图 -->
      <view v-else class="book-list">
        <view
          v-for="book in displayedBooks"
          :key="book.id"
          class="list-item"
          @tap="onBookTap(book)"
          @longpress="onBookLongPress(book)"
        >
          <view v-if="manageMode" class="list-check" :class="{ selected: selectedIds.has(book.id) }">
            {{ selectedIds.has(book.id) ? '✓' : '' }}
          </view>
          <BookCover :book="book" compact />
          <view class="list-info">
            <view class="list-head">
              <text class="list-title">{{ book.title }}</text>
              <text class="format-pill">{{ book.format.toUpperCase() }}</text>
            </view>
            <text class="list-author">{{ book.author }} · {{ book.totalChapters }} 章</text>
            <view class="progress-track">
              <view class="progress-fill" :style="{ width: `${book.progress}%` }" />
            </view>
            <text class="list-meta">
              {{ book.progress > 0 ? `已读 ${book.progress.toFixed(1)}%` : '未读' }} ·
              {{ formatFileSize(book.fileSize) }}
            </text>
          </view>
        </view>
      </view>
    </view>

    <!-- 批量管理底栏 -->
    <view v-if="manageMode" class="manage-bar">
      <text class="manage-count">已选 {{ selectedIds.size }} 本</text>
      <view class="manage-actions">
        <view class="manage-btn" @tap="batchTogglePin">置顶</view>
        <view class="manage-btn" @tap="openMoveGroupModal">分组</view>
        <view class="manage-btn danger" @tap="batchDelete">删除</view>
        <view class="manage-btn done" @tap="toggleManageMode">完成</view>
      </view>
    </view>

    <!-- 新建分组弹窗 -->
    <view v-if="showGroupModal" class="modal-mask" @tap="showGroupModal = false">
      <view class="modal-card" @tap.stop>
        <text class="modal-title">新建书架分组</text>
        <input v-model="newGroupName" class="modal-input" placeholder="如：科幻、社科、睡前读物" focus />
        <view class="modal-footer">
          <view class="modal-btn cancel" @tap="showGroupModal = false">取消</view>
          <view class="modal-btn primary" @tap="confirmCreateGroup">创建</view>
        </view>
      </view>
    </view>

    <!-- 移动分组弹窗 -->
    <view v-if="showMoveModal" class="modal-mask" @tap="showMoveModal = false">
      <view class="modal-card" @tap.stop>
        <text class="modal-title">移动到分组</text>
        <view class="group-picker">
          <view class="picker-row" @tap="confirmMoveGroup('all')">默认（全部）</view>
          <view
            v-for="g in bookshelfStore.groups"
            :key="g.id"
            class="picker-row"
            @tap="confirmMoveGroup(g.id)"
          >
            {{ g.name }}
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useBookshelfStore, type SortMode } from '@/stores/bookshelf'
import { useSettingsStore } from '@/stores/settings'
import { cloudSyncService } from '@/core/sync'
import type { BookMeta } from '@/types/ebook'
import BookCover from '@/components/BookCover.vue'
import { formatFileSize } from '@/utils/text'

const bookshelfStore = useBookshelfStore()
const settingsStore = useSettingsStore()

const viewMode = ref<'grid' | 'list'>('grid')
const sortMode = ref<SortMode>('lastRead')
const activeGroupId = ref<string>('all')
const showSearch = ref(false)
const searchKeyword = ref('')
const showMoreMenu = ref(false)
const manageMode = ref(false)
const selectedIds = ref<Set<string>>(new Set())

const showGroupModal = ref(false)
const newGroupName = ref('')
const showMoveModal = ref(false)

async function runSilentShelfSync() {
  if (!(await cloudSyncService.canSync())) return
  const res = await cloudSyncService.syncNow({ silent: true })
  if (res.ok) {
    await settingsStore.init()
    bookshelfStore.initialized = false
    await bookshelfStore.init()
  }
}

function handleVisibilityChange() {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    runSilentShelfSync()
  }
}

onMounted(() => {
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange)
  }
})

onUnmounted(() => {
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  }
})

onShow(async () => {
  if (!bookshelfStore.initialized) {
    await bookshelfStore.init()
  }
  await runSilentShelfSync()
})

// 本周累计阅读分钟数
const weeklyMinutes = computed(() => {
  const now = new Date()
  const weekKeys = new Set<string>()
  for (let i = 0; i < 7; i++) {
    const d = new Date(now)
    d.setDate(now.getDate() - i)
    weekKeys.add(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    )
  }
  const totalSec = bookshelfStore.stats
    .filter((s) => weekKeys.has(s.date))
    .reduce((sum, s) => sum + s.seconds, 0)
  return Math.floor(totalSec / 60)
})

const sortLabel = computed(() => {
  if (sortMode.value === 'lastRead') return '最近阅读'
  if (sortMode.value === 'addedAt') return '添加时间'
  return '按书名'
})

const displayedBooks = computed(() =>
  bookshelfStore.getSortedBooks(activeGroupId.value, sortMode.value, searchKeyword.value)
)

const recentBook = computed<BookMeta | null>(() => {
  const readBooks = bookshelfStore.books.filter((b) => b.lastReadAt > 0)
  if (readBooks.length === 0) return bookshelfStore.books[0] || null
  return [...readBooks].sort((a, b) => b.lastReadAt - a.lastReadAt)[0]
})

function goStats() {
  uni.switchTab({ url: '/pages/stats/index' })
}

function toggleSearch() {
  showMoreMenu.value = false
  showSearch.value = !showSearch.value
  if (!showSearch.value) searchKeyword.value = ''
}

function closeSearch() {
  showSearch.value = false
  searchKeyword.value = ''
}

function handleMenuAction(action: 'import' | 'view' | 'sort' | 'group' | 'manage') {
  showMoreMenu.value = false
  if (action === 'import') triggerImport()
  else if (action === 'view') toggleViewMode()
  else if (action === 'sort') cycleSortMode()
  else if (action === 'group') openNewGroupModal()
  else if (action === 'manage') toggleManageMode()
}

function toggleViewMode() {
  viewMode.value = viewMode.value === 'grid' ? 'list' : 'grid'
}

function cycleSortMode() {
  const order: SortMode[] = ['lastRead', 'addedAt', 'title']
  const next = order[(order.indexOf(sortMode.value) + 1) % order.length]
  sortMode.value = next
  uni.showToast({ title: `已按${sortLabel.value}排序`, icon: 'none' })
}

function toggleManageMode() {
  manageMode.value = !manageMode.value
  selectedIds.value = new Set()
}

function openBook(bookId: string) {
  uni.navigateTo({
    url: `/pages/reader/index?id=${encodeURIComponent(bookId)}`
  })
}

function onBookTap(book: BookMeta) {
  if (!manageMode.value) {
    openBook(book.id)
    return
  }
  const next = new Set(selectedIds.value)
  if (next.has(book.id)) next.delete(book.id)
  else next.add(book.id)
  selectedIds.value = next
}

function onBookLongPress(book: BookMeta) {
  if (!manageMode.value) {
    manageMode.value = true
    selectedIds.value = new Set([book.id])
  }
}

async function batchTogglePin() {
  if (selectedIds.value.size === 0) return
  for (const id of selectedIds.value) {
    await bookshelfStore.togglePin(id)
  }
  uni.showToast({ title: '已更新置顶状态', icon: 'none' })
  toggleManageMode()
}

function openMoveGroupModal() {
  if (selectedIds.value.size === 0) {
    uni.showToast({ title: '请先选择书籍', icon: 'none' })
    return
  }
  showMoveModal.value = true
}

async function confirmMoveGroup(groupId: string) {
  await bookshelfStore.moveBooksToGroup(Array.from(selectedIds.value), groupId)
  showMoveModal.value = false
  uni.showToast({ title: '已移动分组', icon: 'none' })
  toggleManageMode()
}

function batchDelete() {
  if (selectedIds.value.size === 0) return
  uni.showModal({
    title: '删除书籍',
    content: `确定从书架移除选中的 ${selectedIds.value.size} 本书吗？`,
    confirmColor: '#E2524C',
    success: async (res) => {
      if (res.confirm) {
        const ids = Array.from(selectedIds.value)
        const targets = bookshelfStore.books
          .filter((b) => selectedIds.value.has(b.id))
          .map((b) => ({ title: b.title, format: b.format }))
        await bookshelfStore.deleteBooks(ids)
        uni.showToast({ title: '已删除', icon: 'none' })
        toggleManageMode()
        cloudSyncService.recordDeletedBooks(targets)
      }
    }
  })
}

function openNewGroupModal() {
  newGroupName.value = ''
  showGroupModal.value = true
}

async function confirmCreateGroup() {
  if (!newGroupName.value.trim()) return
  await bookshelfStore.createGroup(newGroupName.value)
  showGroupModal.value = false
  uni.showToast({ title: '分组已创建', icon: 'none' })
}

function confirmDeleteGroup(groupId: string, name: string) {
  uni.showModal({
    title: '删除分组',
    content: `确定删除分组「${name}」吗？（组内书籍不会删除）`,
    success: async (res) => {
      if (res.confirm) {
        await bookshelfStore.deleteGroup(groupId)
        if (activeGroupId.value === groupId) activeGroupId.value = 'all'
      }
    }
  })
}

function triggerImport() {
  // #ifdef H5
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.txt,.epub,text/plain,application/epub+zip'
  input.multiple = true
  input.onchange = async () => {
    const files = Array.from(input.files || [])
    if (files.length === 0) return
    uni.showLoading({ title: '正在解析电子书…' })
    let importedCount = 0
    try {
      for (const file of files) {
        const buffer = await file.arrayBuffer()
        const meta = await bookshelfStore.importBookBuffer(file.name, buffer)
        if (meta) await cloudSyncService.clearDeletedBook(meta.title, meta.format)
        importedCount++
      }
      uni.hideLoading()
      uni.showToast({ title: `成功导入 ${importedCount} 本书`, icon: 'success' })
      if (await cloudSyncService.canSync()) {
        cloudSyncService.syncNow({ silent: true, force: true })
      }
    } catch (err) {
      uni.hideLoading()
      console.error(err)
      uni.showToast({ title: '部分文件解析失败，请确认格式为 TXT/EPUB', icon: 'none' })
    }
  }
  input.click()
  // #endif

  // #ifndef H5
  uni.showModal({
    title: '导入本地电子书',
    content: '在 App 端可通过系统文件管理器选择 TXT/EPUB 或通过外部应用「用清风阅读打开」导入。',
    showCancel: false
  })
  // #endif
}
</script>

<style lang="scss" scoped>
.shelf-page {
  min-height: 100vh;
  background-color: #ffffff;
  padding-bottom: 160rpx;
}

/* 顶部暖杏渐变区（还原参考图 1 顶部氛围） */
.header-bg {
  position: relative;
  background: linear-gradient(180deg, #faf0e6 0%, #fcf7f2 55%, #ffffff 100%);
  padding: calc(var(--android-status-bar, var(--status-bar-height, 0px)) + 20rpx) 32rpx 16rpx;
}

.top-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 76rpx;
  margin-bottom: 18rpx;
}

.week-stat {
  display: flex;
  align-items: baseline;
  gap: 6rpx;
}

.week-label {
  font-size: 26rpx;
  color: #6e6862;
}

.week-num {
  font-size: 38rpx;
  font-weight: 600;
  color: #222222;
  line-height: 1;
}

.top-icons {
  display: flex;
  align-items: center;
  gap: 32rpx;
}

.icon-btn {
  width: 52rpx;
  height: 52rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 纯 CSS 线性时钟图标 */
.ico-clock {
  position: relative;
  width: 36rpx;
  height: 36rpx;
  border: 3rpx solid #222222;
  border-radius: 50%;

  &::before {
    content: '';
    position: absolute;
    left: 50%;
    top: 7rpx;
    width: 3rpx;
    height: 11rpx;
    background: #222222;
    transform: translateX(-50%);
    border-radius: 2rpx;
  }

  &::after {
    content: '';
    position: absolute;
    left: 50%;
    top: 50%;
    width: 9rpx;
    height: 3rpx;
    background: #222222;
    border-radius: 2rpx;
  }
}

/* 纯 CSS 线性放大镜图标 */
.ico-search {
  position: relative;
  width: 30rpx;
  height: 30rpx;
  border: 3rpx solid #222222;
  border-radius: 50%;
  transform: translate(-3rpx, -3rpx);

  &::after {
    content: '';
    position: absolute;
    right: -9rpx;
    bottom: -7rpx;
    width: 11rpx;
    height: 3rpx;
    background: #222222;
    border-radius: 2rpx;
    transform: rotate(45deg);
  }
}

/* 纯 CSS 三点更多图标 */
.ico-more {
  display: flex;
  align-items: center;
  gap: 6rpx;

  .dot {
    width: 7rpx;
    height: 7rpx;
    border-radius: 50%;
    background: #222222;
  }
}

/* 更多弹出菜单 */
.more-popover {
  position: absolute;
  top: calc(var(--android-status-bar, var(--status-bar-height, 0px)) + 96rpx);
  right: 32rpx;
  z-index: 60;
  width: 280rpx;
  background: #ffffff;
  border-radius: 20rpx;
  padding: 10rpx 0;
  box-shadow: 0 12rpx 36rpx rgba(0, 0, 0, 0.12);
  border: 1px solid rgba(0, 0, 0, 0.04);
}

.pop-item {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 22rpx 28rpx;

  &:active {
    background: #f7f7f7;
  }
}

.pop-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: #cccccc;

  &.red {
    background: #e2524c;
  }
}

.pop-text {
  font-size: 26rpx;
  color: #222222;
}

/* 搜索栏 */
.search-wrap {
  display: flex;
  align-items: center;
  background: #ffffff;
  border-radius: 36rpx;
  padding: 0 28rpx;
  height: 72rpx;
  margin-bottom: 20rpx;
  box-shadow: 0 4rpx 14rpx rgba(0, 0, 0, 0.05);
}

.search-input {
  flex: 1;
  font-size: 26rpx;
  color: #222222;
}

.clear-btn {
  font-size: 24rpx;
  color: #999999;
  padding: 0 14rpx;
}

.cancel-btn {
  font-size: 26rpx;
  color: #e2524c;
  padding-left: 12rpx;
}

/* 参考图 1 顶部纯白双层悬浮卡片 */
.hero-card {
  background: #ffffff;
  border-radius: 24rpx;
  box-shadow: 0 8rpx 28rpx rgba(0, 0, 0, 0.045);
  border: 1px solid rgba(0, 0, 0, 0.03);
  overflow: hidden;
  margin-bottom: 16rpx;
}

.hero-top {
  display: flex;
  align-items: center;
  gap: 24rpx;
  padding: 26rpx 28rpx;
}

.hero-placeholder {
  width: 112rpx;
  height: 112rpx;
  border-radius: 16rpx;
  background: linear-gradient(135deg, #fde8d7 0%, #f9d4b4 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.hero-ph-text {
  font-size: 28rpx;
  font-weight: 700;
  color: #c96a2b;
}

.hero-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.hero-title {
  font-size: 32rpx;
  font-weight: 600;
  color: #222222;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hero-sub {
  font-size: 24rpx;
  color: #999999;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hero-divider {
  height: 1px;
  background: #f3f3f3;
  margin: 0 28rpx;
}

.hero-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 22rpx 28rpx;
}

.hero-tip {
  font-size: 26rpx;
  color: #333333;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hero-action {
  display: flex;
  align-items: center;
  gap: 10rpx;
  flex-shrink: 0;
}

.action-badge {
  width: 38rpx;
  height: 38rpx;
  line-height: 36rpx;
  text-align: center;
  border-radius: 50%;
  background: linear-gradient(135deg, #f8c866 0%, #efa53a 100%);
  color: #ffffff;
  font-size: 26rpx;
  font-weight: 700;
}

.action-text {
  font-size: 26rpx;
  font-weight: 500;
  color: #e2524c;
}

/* 分组筛选条 */
.group-bar {
  padding: 8rpx 32rpx 16rpx;
}

.group-scroll {
  width: 100%;
  white-space: nowrap;
}

.group-list {
  display: inline-flex;
  gap: 16rpx;
}

.group-chip {
  padding: 8rpx 22rpx;
  border-radius: 24rpx;
  background: #f5f5f5;
  color: #666666;
  font-size: 24rpx;

  &.active {
    background: #fdeceb;
    color: #e2524c;
    font-weight: 500;
  }
}

/* 书架主体 */
.shelf-body {
  padding: 20rpx 32rpx 0;
}

.book-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 36rpx 30rpx;
}

.grid-item {
  display: flex;
  flex-direction: column;
}

.cover-wrap {
  position: relative;
}

.select-overlay {
  position: absolute;
  inset: 0;
  border-radius: 10rpx;
  background: rgba(0, 0, 0, 0.22);
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  padding: 12rpx;

  &.selected {
    background: rgba(226, 82, 76, 0.28);
  }
}

.check-mark {
  width: 40rpx;
  height: 40rpx;
  line-height: 40rpx;
  text-align: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.94);
  color: #e2524c;
  font-size: 24rpx;
  font-weight: 700;
}

.grid-title {
  margin-top: 16rpx;
  font-size: 27rpx;
  font-weight: 500;
  color: #222222;
  line-height: 1.38;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.grid-sub {
  margin-top: 6rpx;
  font-size: 22rpx;
  color: #999999;
}

/* 列表视图 */
.book-list {
  display: flex;
  flex-direction: column;
  gap: 24rpx;
}

.list-item {
  display: flex;
  align-items: center;
  gap: 24rpx;
  padding-bottom: 24rpx;
  border-bottom: 1px solid #f2f2f2;
}

.list-check {
  width: 40rpx;
  height: 40rpx;
  line-height: 36rpx;
  text-align: center;
  border-radius: 50%;
  border: 2px solid #d0d0d0;
  color: #ffffff;
  font-size: 24rpx;
  flex-shrink: 0;

  &.selected {
    background: #e2524c;
    border-color: #e2524c;
  }
}

.list-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}

.list-title {
  font-size: 30rpx;
  font-weight: 600;
  color: #222222;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.format-pill {
  font-size: 19rpx;
  color: #e2524c;
  background: #fdeceb;
  padding: 3rpx 10rpx;
  border-radius: 6rpx;
  flex-shrink: 0;
}

.list-author,
.list-meta {
  font-size: 23rpx;
  color: #999999;
}

.progress-track {
  height: 6rpx;
  background: #f0f0f0;
  border-radius: 3rpx;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: #e2524c;
  border-radius: 3rpx;
}

/* 空状态 */
.empty-shelf {
  margin-top: 120rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16rpx;
  text-align: center;
}

.empty-title {
  font-size: 30rpx;
  font-weight: 600;
  color: #333333;
}

.empty-sub {
  font-size: 24rpx;
  color: #999999;
}

.empty-btn {
  margin-top: 16rpx;
  padding: 18rpx 48rpx;
  border-radius: 36rpx;
  background: #e2524c;
  color: #ffffff;
  font-size: 26rpx;
  font-weight: 500;
}

/* 批量管理底栏 */
.manage-bar {
  position: fixed;
  left: 28rpx;
  right: 28rpx;
  bottom: calc(120rpx + env(safe-area-inset-bottom, 0px));
  background: #222222;
  color: #ffffff;
  border-radius: 24rpx;
  padding: 20rpx 26rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  box-shadow: 0 12rpx 32rpx rgba(0, 0, 0, 0.22);
  z-index: 90;
}

.manage-count {
  font-size: 25rpx;
}

.manage-actions {
  display: flex;
  gap: 12rpx;
}

.manage-btn {
  padding: 10rpx 20rpx;
  border-radius: 16rpx;
  background: rgba(255, 255, 255, 0.14);
  font-size: 23rpx;

  &.danger {
    background: #e2524c;
  }

  &.done {
    background: #ffffff;
    color: #222222;
    font-weight: 600;
  }
}

/* 弹窗 */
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

.group-picker {
  display: flex;
  flex-direction: column;
}

.picker-row {
  padding: 24rpx 12rpx;
  border-bottom: 1px solid #f2f2f2;
  font-size: 28rpx;
  color: #222222;

  &:last-child {
    border-bottom: none;
  }
}

/* 电脑宽屏网页端专属桌面布局（类似微信读书/Apple Books 桌面端） */
@media (min-width: 768px) {
  .shelf-page {
    padding-bottom: 100px;
  }

  .header-bg {
    padding: 20px 32px 16px;
  }

  .top-bar,
  .search-wrap,
  .hero-card,
  .group-bar,
  .shelf-body {
    max-width: 1080px;
    margin-left: auto;
    margin-right: auto;
  }

  .top-bar {
    height: 48px;
    margin-bottom: 14px;
  }

  .week-label {
    font-size: 14px;
  }

  .week-num {
    font-size: 22px;
  }

  .top-icons {
    gap: 18px;
  }

  .icon-btn {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    cursor: pointer;
    transition: background 0.18s ease;

    &:hover {
      background: rgba(0, 0, 0, 0.05);
    }
  }

  .ico-clock {
    width: 19px;
    height: 19px;
    border-width: 1.8px;
    &::before {
      top: 3px;
      width: 1.8px;
      height: 6px;
    }
    &::after {
      width: 5px;
      height: 1.8px;
    }
  }

  .ico-search {
    width: 16px;
    height: 16px;
    border-width: 1.8px;
    &::after {
      right: -5px;
      bottom: -4px;
      width: 6px;
      height: 1.8px;
    }
  }

  .ico-more {
    gap: 3px;
    .dot {
      width: 4px;
      height: 4px;
    }
  }

  .more-popover {
    top: 66px;
    right: max(32px, calc((100vw - 1080px) / 2));
    width: 180px;
    border-radius: 12px;
    padding: 6px 0;
  }

  .pop-item {
    padding: 10px 16px;
    gap: 10px;
    cursor: pointer;
  }

  .pop-text {
    font-size: 13px;
  }

  .hero-card {
    border-radius: 16px;
    margin-bottom: 10px;
  }

  .hero-top {
    padding: 16px 22px;
    gap: 16px;
    cursor: pointer;
  }

  .hero-title {
    font-size: 17px;
  }

  .hero-sub {
    font-size: 13px;
  }

  .hero-divider {
    margin: 0 22px;
  }

  .hero-bottom {
    padding: 12px 22px;
  }

  .hero-tip {
    font-size: 13px;
  }

  .hero-action {
    cursor: pointer;
    gap: 6px;
  }

  .action-badge {
    width: 22px;
    height: 22px;
    line-height: 21px;
    font-size: 15px;
  }

  .action-text {
    font-size: 13px;
  }

  .group-bar {
    padding: 6px 32px 12px;
  }

  .group-chip {
    padding: 5px 14px;
    font-size: 13px;
    cursor: pointer;
  }

  .shelf-body {
    padding: 18px 32px 0;
  }

  .book-grid {
    grid-template-columns: repeat(auto-fill, minmax(146px, 162px));
    justify-content: space-between;
    gap: 28px 24px;
  }

  .grid-item {
    cursor: pointer;
    transition: transform 0.2s ease;

    &:hover {
      transform: translateY(-4px);
    }
  }

  .grid-title {
    margin-top: 10px;
    font-size: 14px;
    line-height: 1.4;
  }

  .grid-sub {
    margin-top: 4px;
    font-size: 12px;
  }

  .manage-bar {
    max-width: 560px;
    left: 50%;
    right: auto;
    transform: translateX(-50%);
    bottom: 84px;
    padding: 12px 18px;
    border-radius: 14px;
  }
}
</style>
