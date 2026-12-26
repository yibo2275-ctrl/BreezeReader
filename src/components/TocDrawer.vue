<template>
  <view v-if="visible" class="drawer-mask" @tap="$emit('close')">
    <view class="drawer-panel" :style="panelStyle" @tap.stop>
      <view class="drawer-header" :style="{ borderBottomColor: theme.border }">
        <view class="book-heading">
          <text class="book-name" :style="{ color: theme.text }">{{ bookTitle }}</text>
          <text class="book-sub" :style="{ color: theme.secondaryText }">共 {{ outlines.length }} 章</text>
        </view>
        <view class="close-btn" :style="{ color: theme.secondaryText }" @tap="$emit('close')">✕</view>
      </view>

      <view class="tab-bar" :style="{ borderBottomColor: theme.border }">
        <view
          v-for="tab in tabs"
          :key="tab.id"
          class="tab-item"
          :class="{ active: activeTab === tab.id }"
          :style="{
            color: activeTab === tab.id ? theme.accent : theme.secondaryText,
            borderBottomColor: activeTab === tab.id ? theme.accent : 'transparent'
          }"
          @tap="activeTab = tab.id"
        >
          {{ tab.label }}
        </view>
      </view>

      <!-- 目录 -->
      <view v-if="activeTab === 'toc'" class="tab-body">
        <view class="sub-toolbar" :style="{ borderBottomColor: theme.border }">
          <text class="sub-tip" :style="{ color: theme.secondaryText }">
            当前第 {{ currentChapterIndex + 1 }} / {{ outlines.length }} 章
          </text>
          <text class="action-link" :style="{ color: theme.accent }" @tap="reverseOrder = !reverseOrder">
            {{ reverseOrder ? '切换正序 ↑' : '切换倒序 ↓' }}
          </text>
        </view>
        <scroll-view scroll-y class="list-scroll">
          <view
            v-for="ch in displayedOutlines"
            :key="ch.index"
            class="toc-row"
            :style="{ borderBottomColor: theme.border }"
            @tap="$emit('select-chapter', ch.index)"
          >
            <text
              class="toc-title"
              :style="{
                color: ch.index === currentChapterIndex ? theme.accent : theme.text,
                fontWeight: ch.index === currentChapterIndex ? '600' : '400'
              }"
            >
              {{ ch.title }}
            </text>
            <text v-if="ch.index === currentChapterIndex" class="current-tag" :style="{ color: theme.accent }">
              在读
            </text>
          </view>
        </scroll-view>
      </view>

      <!-- 书签 -->
      <view v-else-if="activeTab === 'bookmarks'" class="tab-body">
        <scroll-view scroll-y class="list-scroll">
          <view v-if="bookmarks.length === 0" class="empty-state" :style="{ color: theme.secondaryText }">
            暂无书签，点击阅读页右上角书签按钮即可添加
          </view>
          <view
            v-for="bm in bookmarks"
            :key="bm.id"
            class="card-row"
            :style="{ borderBottomColor: theme.border }"
            @tap="$emit('select-bookmark', bm)"
          >
            <view class="card-top">
              <text class="card-title" :style="{ color: theme.text }">{{ bm.chapterTitle }}</text>
              <text class="delete-link" @tap.stop="$emit('delete-bookmark', bm.id)">删除</text>
            </view>
            <text class="card-excerpt" :style="{ color: theme.secondaryText }">{{ bm.excerpt }}</text>
          </view>
        </scroll-view>
      </view>

      <!-- 笔记 -->
      <view v-else-if="activeTab === 'notes'" class="tab-body">
        <view class="sub-toolbar" :style="{ borderBottomColor: theme.border }">
          <text class="sub-tip" :style="{ color: theme.secondaryText }">共 {{ notes.length }} 条划线/笔记</text>
          <text v-if="notes.length > 0" class="action-link" :style="{ color: theme.accent }" @tap="$emit('export-notes')">
            复制 Markdown
          </text>
        </view>
        <scroll-view scroll-y class="list-scroll">
          <view v-if="notes.length === 0" class="empty-state" :style="{ color: theme.secondaryText }">
            长按正文段落即可划线与记录想法
          </view>
          <view
            v-for="item in notes"
            :key="item.id"
            class="card-row"
            :style="{ borderBottomColor: theme.border }"
            @tap="$emit('select-chapter', item.chapterIndex)"
          >
            <view class="card-top">
              <text class="card-title" :style="{ color: theme.secondaryText }">{{ item.chapterTitle }}</text>
              <text class="delete-link" @tap.stop="$emit('delete-note', item.id)">删除</text>
            </view>
            <view class="quote-box" :class="`color-${item.color}`">
              <text class="quote-text" :style="{ color: theme.text }">{{ item.quote }}</text>
            </view>
            <text v-if="item.note" class="note-comment" :style="{ color: theme.text }">想法：{{ item.note }}</text>
          </view>
        </scroll-view>
      </view>

      <!-- 全文搜索 -->
      <view v-else class="tab-body">
        <view class="search-bar" :style="{ borderBottomColor: theme.border }">
          <input
            v-model="keyword"
            class="search-input"
            :style="{ color: theme.text, backgroundColor: theme.bg }"
            placeholder="输入书中关键词…"
            confirm-type="search"
            @confirm="triggerSearch"
          />
          <view class="search-btn" :style="{ backgroundColor: theme.accent }" @tap="triggerSearch">搜索</view>
        </view>
        <scroll-view scroll-y class="list-scroll">
          <view v-if="searching" class="empty-state" :style="{ color: theme.secondaryText }">正在检索全书…</view>
          <view v-else-if="hasSearched && searchResults.length === 0" class="empty-state" :style="{ color: theme.secondaryText }">
            未找到匹配内容
          </view>
          <view
            v-for="(res, idx) in searchResults"
            :key="`${res.chapterIndex}_${res.paragraphIndex}_${idx}`"
            class="card-row"
            :style="{ borderBottomColor: theme.border }"
            @tap="$emit('select-search', res)"
          >
            <text class="card-title" :style="{ color: theme.accent }">{{ res.chapterTitle }}</text>
            <text class="card-excerpt" :style="{ color: theme.text }">{{ res.snippet }}</text>
          </view>
        </scroll-view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Bookmark, ChapterOutline, ReadingNote, SearchResult, ThemePalette } from '@/types/ebook'

const props = defineProps<{
  visible: boolean
  bookTitle: string
  outlines: ChapterOutline[]
  currentChapterIndex: number
  bookmarks: Bookmark[]
  notes: ReadingNote[]
  searchResults: SearchResult[]
  searching: boolean
  theme: ThemePalette
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select-chapter', chapterIndex: number): void
  (e: 'select-bookmark', bookmark: Bookmark): void
  (e: 'delete-bookmark', id: string): void
  (e: 'delete-note', id: string): void
  (e: 'export-notes'): void
  (e: 'search', keyword: string): void
  (e: 'select-search', result: SearchResult): void
}>()

const tabs = [
  { id: 'toc', label: '目录' },
  { id: 'bookmarks', label: '书签' },
  { id: 'notes', label: '笔记' },
  { id: 'search', label: '搜索' }
] as const

type TabId = (typeof tabs)[number]['id']

const activeTab = ref<TabId>('toc')
const reverseOrder = ref(false)
const keyword = ref('')
const hasSearched = ref(false)

const panelStyle = computed(() => ({
  backgroundColor: props.theme.surface
}))

const displayedOutlines = computed(() => {
  return reverseOrder.value ? [...props.outlines].reverse() : props.outlines
})

function triggerSearch() {
  if (!keyword.value.trim()) return
  hasSearched.value = true
  emit('search', keyword.value.trim())
}
</script>

<style lang="scss" scoped>
.drawer-mask {
  position: fixed;
  inset: 0;
  z-index: 120;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
}

.drawer-panel {
  width: 82%;
  max-width: 640rpx;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding-top: var(--status-bar-height, 0px);
  box-shadow: 12rpx 0 36rpx rgba(0, 0, 0, 0.2);
}

.drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 28rpx 28rpx 20rpx;
  border-bottom: 1px solid transparent;
}

.book-heading {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}

.book-name {
  font-size: 32rpx;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.book-sub {
  font-size: 22rpx;
}

.close-btn {
  padding: 12rpx 16rpx;
  font-size: 30rpx;
}

.tab-bar {
  display: flex;
  border-bottom: 1px solid transparent;
}

.tab-item {
  flex: 1;
  text-align: center;
  font-size: 26rpx;
  padding: 20rpx 0;
  border-bottom: 4rpx solid transparent;
  font-weight: 500;
}

.tab-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.sub-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16rpx 28rpx;
  border-bottom: 1px solid transparent;
}

.sub-tip {
  font-size: 22rpx;
}

.action-link {
  font-size: 24rpx;
  font-weight: 500;
}

.list-scroll {
  flex: 1;
  min-height: 0;
}

.toc-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24rpx 28rpx;
  border-bottom: 1px solid transparent;
}

.toc-title {
  flex: 1;
  font-size: 27rpx;
  line-height: 1.4;
  padding-right: 16rpx;
}

.current-tag {
  font-size: 20rpx;
  flex-shrink: 0;
}

.card-row {
  padding: 24rpx 28rpx;
  border-bottom: 1px solid transparent;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.card-title {
  font-size: 25rpx;
  font-weight: 500;
}

.delete-link {
  font-size: 22rpx;
  color: #c85250;
  padding: 4rpx 8rpx;
}

.card-excerpt {
  font-size: 24rpx;
  line-height: 1.55;
}

.quote-box {
  padding: 12rpx 16rpx;
  border-left: 6rpx solid #c58a4b;
  border-radius: 8rpx;
  background: rgba(197, 138, 75, 0.1);

  &.color-green {
    border-left-color: #2c5f4f;
    background: rgba(44, 95, 79, 0.1);
  }
  &.color-blue {
    border-left-color: #3a6ea5;
    background: rgba(58, 110, 165, 0.1);
  }
  &.color-rose {
    border-left-color: #b85d6c;
    background: rgba(184, 93, 108, 0.1);
  }
}

.quote-text {
  font-size: 24rpx;
  line-height: 1.55;
}

.note-comment {
  font-size: 24rpx;
  line-height: 1.5;
}

.search-bar {
  display: flex;
  gap: 16rpx;
  padding: 20rpx 24rpx;
  border-bottom: 1px solid transparent;
}

.search-input {
  flex: 1;
  height: 68rpx;
  padding: 0 22rpx;
  border-radius: 34rpx;
  font-size: 26rpx;
}

.search-btn {
  height: 68rpx;
  line-height: 68rpx;
  padding: 0 28rpx;
  border-radius: 34rpx;
  color: #ffffff;
  font-size: 25rpx;
  font-weight: 500;
}

.empty-state {
  padding: 120rpx 40rpx;
  text-align: center;
  font-size: 26rpx;
  line-height: 1.6;
}
</style>
