<template>
  <view class="stats-page">
    <!-- 顶部暖杏渐变头 -->
    <view class="stats-header">
      <view class="page-header">
        <text class="page-title">阅读记录</text>
      </view>

      <!-- 今日目标白底悬浮卡片 -->
      <view class="hero-card">
        <view class="hero-top">
          <view>
            <text class="hero-label">今日阅读</text>
            <text class="hero-value">{{ formatDuration(bookshelfStore.todayStat.seconds) }}</text>
          </view>
          <view class="goal-badge">
            目标 {{ settingsStore.settings.dailyGoalMinutes }} 分钟
          </view>
        </view>
        <view class="goal-track">
          <view class="goal-fill" :style="{ width: `${todayGoalPercent}%` }" />
        </view>
        <view class="metric-grid">
          <view class="metric-item">
            <text class="metric-num">{{ formatDuration(bookshelfStore.totalReadingSeconds) }}</text>
            <text class="metric-label">累计阅读</text>
          </view>
          <view class="metric-item">
            <text class="metric-num">{{ bookshelfStore.readingStreakDays }} 天</text>
            <text class="metric-label">连续阅读</text>
          </view>
          <view class="metric-item">
            <text class="metric-num">{{ bookshelfStore.allNotes.length }}</text>
            <text class="metric-label">书摘笔记</text>
          </view>
        </view>
      </view>
    </view>

    <view class="stats-body">
      <!-- 近 7 日趋势 -->
      <view class="section-card">
        <text class="section-title">近 7 日阅读时长</text>
        <view class="bar-chart">
          <view v-for="day in last7Days" :key="day.date" class="bar-col">
            <text class="bar-val">{{ day.mins > 0 ? `${day.mins}m` : '' }}</text>
            <view class="bar-track">
              <view class="bar-fill" :style="{ height: `${day.heightPercent}%` }" />
            </view>
            <text class="bar-label">{{ day.shortLabel }}</text>
          </view>
        </view>
      </view>

      <!-- 书摘与笔记汇总 -->
      <view class="section-card">
        <view class="section-head">
          <text class="section-title">最近划线与笔记</text>
          <text class="section-count">{{ bookshelfStore.allNotes.length }} 条</text>
        </view>
        <view v-if="bookshelfStore.allNotes.length === 0" class="empty-tip">
          还没有书摘笔记，阅读时长按任意段落即可划线记录想法。
        </view>
        <view
          v-for="note in bookshelfStore.allNotes.slice(0, 12)"
          :key="note.id"
          class="note-row"
          @tap="openBook(note.bookId)"
        >
          <text class="note-book">{{ getBookTitle(note.bookId) }} · {{ note.chapterTitle }}</text>
          <view class="note-quote" :class="`c-${note.color}`">{{ note.quote }}</view>
          <text v-if="note.note" class="note-body">想法：{{ note.note }}</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useBookshelfStore } from '@/stores/bookshelf'
import { useSettingsStore } from '@/stores/settings'
import { formatDuration } from '@/utils/text'

const bookshelfStore = useBookshelfStore()
const settingsStore = useSettingsStore()

onShow(async () => {
  if (!bookshelfStore.initialized) await bookshelfStore.init()
  await bookshelfStore.refreshNotesAndBookmarks()
})

const todayGoalPercent = computed(() => {
  const goalSec = Math.max(60, settingsStore.settings.dailyGoalMinutes * 60)
  return Math.min(100, Math.round((bookshelfStore.todayStat.seconds / goalSec) * 100))
})

const last7Days = computed(() => {
  const map = new Map(bookshelfStore.stats.map((s) => [s.date, s.seconds]))
  const rows: { date: string; shortLabel: string; mins: number; seconds: number }[] = []
  const now = new Date()
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(now.getDate() - i)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const sec = map.get(key) || 0
    rows.push({
      date: key,
      shortLabel: i === 0 ? '今天' : `${d.getMonth() + 1}/${d.getDate()}`,
      mins: Math.round(sec / 60),
      seconds: sec
    })
  }
  const maxSec = Math.max(600, ...rows.map((r) => r.seconds))
  return rows.map((r) => ({
    ...r,
    heightPercent: r.seconds > 0 ? Math.max(10, Math.round((r.seconds / maxSec) * 100)) : 4
  }))
})

function getBookTitle(bookId: string): string {
  return bookshelfStore.books.find((b) => b.id === bookId)?.title || '已移除书籍'
}

function openBook(bookId: string) {
  uni.navigateTo({ url: `/pages/reader/index?id=${encodeURIComponent(bookId)}` })
}
</script>

<style lang="scss" scoped>
.stats-page {
  min-height: 100vh;
  background: #f6f6f6;
  padding-bottom: 140rpx;
}

.stats-header {
  background: linear-gradient(180deg, #faf0e6 0%, #fcf8f4 55%, #f6f6f6 100%);
  padding: calc(var(--android-status-bar, var(--status-bar-height, 0px)) + 28rpx) 32rpx 24rpx;
}

.page-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 24rpx;
}

.page-title {
  font-size: 38rpx;
  font-weight: 700;
  color: #222222;
}

.hero-card {
  background: #ffffff;
  color: #222222;
  border-radius: 24rpx;
  padding: 32rpx;
  display: flex;
  flex-direction: column;
  gap: 22rpx;
  box-shadow: 0 8rpx 26rpx rgba(0, 0, 0, 0.045);
}

.hero-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.hero-label {
  display: block;
  font-size: 24rpx;
  color: #999999;
}

.hero-value {
  display: block;
  margin-top: 8rpx;
  font-size: 44rpx;
  font-weight: 700;
  color: #222222;
}

.goal-badge {
  font-size: 22rpx;
  padding: 8rpx 20rpx;
  border-radius: 24rpx;
  background: #fdeceb;
  color: #e2524c;
  font-weight: 500;
}

.goal-track {
  height: 10rpx;
  border-radius: 5rpx;
  background: #f2f2f2;
  overflow: hidden;
}

.goal-fill {
  height: 100%;
  border-radius: 5rpx;
  background: linear-gradient(90deg, #f0766e 0%, #e2524c 100%);
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  padding-top: 16rpx;
  border-top: 1px solid #f4f4f4;
}

.metric-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6rpx;
}

.metric-num {
  font-size: 30rpx;
  font-weight: 700;
  color: #222222;
}

.metric-label {
  font-size: 22rpx;
  color: #999999;
}

.stats-body {
  padding: 0 32rpx;
  display: flex;
  flex-direction: column;
  gap: 22rpx;
}

.section-card {
  background: #ffffff;
  border-radius: 24rpx;
  padding: 28rpx 30rpx;
  display: flex;
  flex-direction: column;
  gap: 20rpx;
  box-shadow: 0 4rpx 16rpx rgba(0, 0, 0, 0.03);
}

.section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.section-title {
  font-size: 30rpx;
  font-weight: 600;
  color: #222222;
}

.section-count {
  font-size: 23rpx;
  color: #999999;
}

.bar-chart {
  height: 220rpx;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12rpx;
  padding-top: 16rpx;
}

.bar-col {
  flex: 1;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 8rpx;
}

.bar-val {
  font-size: 19rpx;
  color: #e2524c;
  height: 24rpx;
}

.bar-track {
  width: 24rpx;
  flex: 1;
  background: #f5f5f5;
  border-radius: 12rpx;
  display: flex;
  align-items: flex-end;
  overflow: hidden;
}

.bar-fill {
  width: 100%;
  background: linear-gradient(180deg, #f0766e 0%, #e2524c 100%);
  border-radius: 12rpx;
}

.bar-label {
  font-size: 20rpx;
  color: #999999;
}

.empty-tip {
  padding: 40rpx 12rpx;
  text-align: center;
  font-size: 25rpx;
  color: #999999;
}

.note-row {
  padding: 20rpx 0;
  border-top: 1px solid #f4f4f4;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.note-book {
  font-size: 23rpx;
  color: #999999;
}

.note-quote {
  font-size: 25rpx;
  line-height: 1.55;
  color: #222222;
  padding: 12rpx 16rpx;
  border-radius: 10rpx;
  border-left: 6rpx solid #e8a23a;
  background: #fcf8f2;

  &.c-green {
    border-left-color: #5cb85c;
    background: #f2faf2;
  }
  &.c-blue {
    border-left-color: #4a90e2;
    background: #f2f7fc;
  }
  &.c-rose {
    border-left-color: #e2524c;
    background: #fdf3f2;
  }
}

.note-body {
  font-size: 24rpx;
  color: #666666;
}

@media (min-width: 768px) {
  .stats-page {
    padding-bottom: 100px;
  }

  .stats-header {
    padding: 28px 32px 20px;
  }

  .page-header,
  .hero-card,
  .stats-body {
    max-width: 780px;
    margin-left: auto;
    margin-right: auto;
  }

  .page-title {
    font-size: 24px;
  }

  .hero-card,
  .section-card {
    border-radius: 16px;
    padding: 22px 26px;
  }

  .hero-value {
    font-size: 28px;
  }

  .metric-num {
    font-size: 18px;
  }

  .section-title {
    font-size: 16px;
  }
}
</style>
