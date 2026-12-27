<template>
  <view v-if="visible" class="tts-mask" @tap="$emit('close')">
    <view class="tts-sheet" :style="{ backgroundColor: theme.surface, color: theme.text }" @tap.stop>
      <view class="sheet-head">
        <view class="head-left">
          <text class="sheet-title">真人神经语音听书</text>
          <text class="sheet-sub" :style="{ color: theme.secondaryText }">
            {{ currentPresetName }}
          </text>
        </view>
        <view class="sample-btn" :style="{ color: theme.accent, borderColor: theme.accent }" @tap="$emit('preview')">
          试听一句
        </view>
      </view>

      <!-- 精选主播音色 -->
      <view class="section">
        <text class="sec-label" :style="{ color: theme.secondaryText }">选择主播音色（微软 Neural 神经语音）</text>
        <view class="preset-grid">
          <view
            v-for="item in presets"
            :key="item.id"
            class="preset-chip"
            :class="{ active: isPresetActive(item) }"
            :style="
              isPresetActive(item)
                ? { backgroundColor: theme.accent, color: '#FFFFFF', borderColor: theme.accent }
                : { borderColor: theme.border, color: theme.text }
            "
            @tap="selectPreset(item)"
          >
            <text class="preset-name">{{ item.name }}</text>
          </view>
        </view>
      </view>

      <!-- 语速调节 -->
      <view class="section">
        <text class="sec-label" :style="{ color: theme.secondaryText }">朗读语速</text>
        <view class="rate-row">
          <view
            v-for="r in rates"
            :key="r"
            class="rate-chip"
            :style="
              Math.abs(rate - r) < 0.01
                ? { backgroundColor: theme.accent, color: '#FFFFFF', borderColor: theme.accent }
                : { borderColor: theme.border, color: theme.text }
            "
            @tap="$emit('change-rate', r)"
          >
            {{ r }}x
          </view>
        </view>
      </view>

      <!-- 定时关闭 -->
      <view class="section">
        <text class="sec-label" :style="{ color: theme.secondaryText }">定时关闭</text>
        <view class="rate-row">
          <view
            v-for="m in sleepOptions"
            :key="m"
            class="rate-chip"
            :style="
              sleepMinutes === m
                ? { backgroundColor: theme.accent, color: '#FFFFFF', borderColor: theme.accent }
                : { borderColor: theme.border, color: theme.text }
            "
            @tap="$emit('change-sleep', m)"
          >
            {{ m === 0 ? '不定时' : `${m}分` }}
          </view>
        </view>
      </view>

      <!-- 底部主操作 -->
      <view class="sheet-footer">
        <view
          class="primary-btn"
          :style="{ backgroundColor: ttsActive ? '#E2524C' : theme.accent }"
          @tap="$emit('toggle-play')"
        >
          {{ ttsActive ? '停止朗读' : '开始朗读本页' }}
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { TTS_VOICE_PRESETS, type TtsVoicePreset } from '@/core/tts'
import type { ThemePalette } from '@/types/ebook'

const props = defineProps<{
  visible: boolean
  ttsActive: boolean
  engine: 'cloud' | 'system'
  voiceId: string
  rate: number
  sleepMinutes: number
  theme: ThemePalette
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'change-voice', engine: 'cloud' | 'system', voiceId: string): void
  (e: 'change-rate', rate: number): void
  (e: 'change-sleep', minutes: number): void
  (e: 'preview'): void
  (e: 'toggle-play'): void
}>()

const presets = TTS_VOICE_PRESETS
const rates = [0.8, 1.0, 1.15, 1.3, 1.5]
const sleepOptions = [0, 15, 30, 60]

const currentPresetName = computed(() => {
  const found = presets.find((p) =>
    props.engine === 'system' ? p.engine === 'system' : p.voiceId === props.voiceId
  )
  return found ? found.name : '晓晓 · 温柔女声'
})

function isPresetActive(item: TtsVoicePreset): boolean {
  if (item.engine === 'system') return props.engine === 'system'
  return props.engine === 'cloud' && props.voiceId === item.voiceId
}

function selectPreset(item: TtsVoicePreset) {
  emit('change-voice', item.engine, item.voiceId)
}
</script>

<style lang="scss" scoped>
.tts-mask {
  position: fixed;
  inset: 0;
  z-index: 130;
  background: rgba(0, 0, 0, 0.36);
  display: flex;
  align-items: flex-end;
}

.tts-sheet {
  width: 100%;
  border-radius: 28rpx 28rpx 0 0;
  padding: 30rpx 30rpx calc(30rpx + var(--android-nav-bar, env(safe-area-inset-bottom, 0px)));
  display: flex;
  flex-direction: column;
  gap: 24rpx;
  box-shadow: 0 -8rpx 30rpx rgba(0, 0, 0, 0.14);
}

.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.head-left {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}

.sheet-title {
  font-size: 30rpx;
  font-weight: 700;
}

.sheet-sub {
  font-size: 22rpx;
}

.sample-btn {
  padding: 8rpx 22rpx;
  border-radius: 24rpx;
  border: 1px solid currentColor;
  font-size: 23rpx;
  font-weight: 500;
}

.section {
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}

.sec-label {
  font-size: 23rpx;
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 14rpx;
}

.preset-chip {
  height: 68rpx;
  border-radius: 14rpx;
  border: 1px solid transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24rpx;
  font-weight: 500;
}

.rate-row {
  display: flex;
  gap: 12rpx;
}

.rate-chip {
  flex: 1;
  height: 58rpx;
  line-height: 56rpx;
  text-align: center;
  border-radius: 14rpx;
  border: 1px solid transparent;
  font-size: 23rpx;
}

.sheet-footer {
  padding-top: 6rpx;
}

.primary-btn {
  height: 82rpx;
  line-height: 82rpx;
  text-align: center;
  border-radius: 41rpx;
  color: #ffffff;
  font-size: 28rpx;
  font-weight: 600;
}

@media (min-width: 768px) {
  .tts-mask {
    justify-content: center;
    align-items: center;
    padding: 24px;
  }

  .tts-sheet {
    max-width: 480px;
    border-radius: 20px;
    padding: 24px;
    gap: 16px;
  }

  .sheet-title {
    font-size: 18px;
  }

  .sheet-sub,
  .sec-label,
  .sample-btn,
  .preset-chip,
  .rate-chip {
    font-size: 13px;
  }

  .preset-chip {
    height: 40px;
    cursor: pointer;
  }

  .rate-chip {
    height: 34px;
    line-height: 32px;
    cursor: pointer;
  }

  .primary-btn {
    height: 44px;
    line-height: 44px;
    font-size: 15px;
    cursor: pointer;
  }
}
</style>
