<template>
  <view class="book-cover" :class="{ 'is-compact': compact, 'is-square': square }">
    <image v-if="book.cover" :src="book.cover" mode="aspectFill" class="cover-img" />

    <!-- 无图封面：采用参考图典雅纸质出版风排版 -->
    <view v-else class="cover-paper" :class="paperVariant">
      <view class="paper-inner">
        <text class="paper-title">{{ book.title }}</text>
        <text v-if="!compact && !square && book.author" class="paper-author">{{ book.author }}</text>
        <text v-if="!compact && !square" class="paper-format">- {{ book.format.toUpperCase() }} -</text>
      </view>
    </view>

    <!-- 极简置顶小书签丝带（仅网格大图显示，绝不遮挡书名） -->
    <view v-if="book.pinned && !compact && !square" class="pin-ribbon" />
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { BookMeta } from '@/types/ebook'

const props = withDefaults(
  defineProps<{
    book: BookMeta
    compact?: boolean
    square?: boolean
    showProgress?: boolean
  }>(),
  {
    compact: false,
    square: false,
    showProgress: false
  }
)

// 根据书名哈希分配淡雅纸质色调，还原参考图的清爽出版质感
const paperVariant = computed(() => {
  const variants = ['v-ivory', 'v-mist', 'v-sand', 'v-ink']
  let hash = 0
  for (let i = 0; i < props.book.title.length; i++) {
    hash = (hash * 31 + props.book.title.charCodeAt(i)) >>> 0
  }
  return variants[hash % variants.length]
})
</script>

<style lang="scss" scoped>
.book-cover {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 4.15;
  border-radius: 10rpx;
  overflow: hidden;
  background: #f3f3f3;
  box-shadow: 0 8rpx 20rpx rgba(0, 0, 0, 0.08), 0 2rpx 6rpx rgba(0, 0, 0, 0.04);

  &.is-compact {
    width: 104rpx;
    height: 142rpx;
    aspect-ratio: auto;
    border-radius: 8rpx;
    flex-shrink: 0;
  }

  &.is-square {
    width: 112rpx;
    height: 112rpx;
    aspect-ratio: auto;
    border-radius: 16rpx;
    flex-shrink: 0;
    box-shadow: 0 6rpx 16rpx rgba(226, 82, 76, 0.12);
  }
}

.cover-img {
  width: 100%;
  height: 100%;
  display: block;
}

.cover-paper {
  width: 100%;
  height: 100%;
  padding: 14rpx;
  display: flex;
  align-items: stretch;
  justify-content: stretch;

  &.v-ivory {
    background: linear-gradient(160deg, #f7f5f0 0%, #ede8df 100%);
    color: #3a3632;
    .paper-inner {
      border-color: rgba(58, 54, 50, 0.14);
    }
    .paper-author,
    .paper-format {
      color: #8c847a;
    }
  }

  &.v-mist {
    background: linear-gradient(160deg, #f3f5f6 0%, #e7ecef 100%);
    color: #2f3a40;
    .paper-inner {
      border-color: rgba(47, 58, 64, 0.14);
    }
    .paper-author,
    .paper-format {
      color: #7c8990;
    }
  }

  &.v-sand {
    background: linear-gradient(160deg, #fbf3e8 0%, #f3e3cc 100%);
    color: #4a3928;
    .paper-inner {
      border-color: rgba(138, 98, 56, 0.18);
    }
    .paper-author,
    .paper-format {
      color: #9b7e5e;
    }
  }

  &.v-ink {
    background: linear-gradient(160deg, #252629 0%, #161719 100%);
    color: #f2efe9;
    .paper-inner {
      border-color: rgba(255, 255, 255, 0.16);
    }
    .paper-author,
    .paper-format {
      color: rgba(255, 255, 255, 0.52);
    }
  }
}

.is-square .cover-paper,
.is-compact .cover-paper {
  padding: 10rpx;
}

.paper-inner {
  flex: 1;
  border: 1px solid rgba(0, 0, 0, 0.1);
  border-radius: 4rpx;
  padding: 16rpx 14rpx;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.is-square .paper-inner,
.is-compact .paper-inner {
  padding: 10rpx 8rpx;
  justify-content: center;
  align-items: center;
  text-align: center;
}

.paper-title {
  font-size: 25rpx;
  font-weight: 600;
  line-height: 1.42;
  letter-spacing: 0.5rpx;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-all;
}

.is-compact .paper-title,
.is-square .paper-title {
  font-size: 20rpx;
  line-height: 1.3;
  -webkit-line-clamp: 2;
}

.paper-author {
  margin-top: auto;
  padding-top: 8rpx;
  font-size: 19rpx;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.paper-format {
  margin-top: 8rpx;
  font-size: 18rpx;
  letter-spacing: 2rpx;
  text-align: center;
}

.pin-ribbon {
  position: absolute;
  top: 0;
  right: 14rpx;
  width: 14rpx;
  height: 24rpx;
  background: #e2524c;
  border-bottom-left-radius: 4rpx;
  border-bottom-right-radius: 4rpx;
  box-shadow: 0 2rpx 6rpx rgba(226, 82, 76, 0.35);
}

@media (min-width: 768px) {
  .book-cover {
    border-radius: 8px;
    box-shadow: 0 6px 16px rgba(0, 0, 0, 0.08), 0 2px 5px rgba(0, 0, 0, 0.04);

    &.is-compact {
      width: 56px;
      height: 76px;
      border-radius: 6px;
    }

    &.is-square {
      width: 58px;
      height: 58px;
      border-radius: 10px;
    }
  }

  .cover-paper {
    padding: 10px;
  }

  .paper-inner {
    padding: 12px 10px;
  }

  .paper-title {
    font-size: 14px;
    line-height: 1.4;
  }

  .paper-author {
    font-size: 11px;
  }

  .paper-format {
    font-size: 10px;
  }

  .pin-ribbon {
    right: 10px;
    width: 9px;
    height: 16px;
  }
}
</style>
