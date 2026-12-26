<template>
  <view v-if="visible" class="sheet-mask" @tap="$emit('close')">
    <view class="sheet-panel" :style="{ backgroundColor: theme.surface, color: theme.text }" @tap.stop>
      <view class="sheet-handle" />

      <!-- 亮度 -->
      <view class="setting-row">
        <text class="row-label" :style="{ color: theme.secondaryText }">亮度</text>
        <view class="row-control slider-wrap">
          <text class="mini-icon">☀</text>
          <slider
            class="flex-slider"
            :value="Math.round(settings.brightness * 100)"
            min="25"
            max="100"
            :activeColor="theme.accent"
            block-size="18"
            @changing="onBrightnessChange"
            @change="onBrightnessChange"
          />
          <text class="val-text">{{ Math.round(settings.brightness * 100) }}%</text>
        </view>
      </view>

      <!-- 字号 -->
      <view class="setting-row">
        <text class="row-label" :style="{ color: theme.secondaryText }">字号</text>
        <view class="row-control stepper-row">
          <view class="step-btn" :style="{ borderColor: theme.border }" @tap="changeFontSize(-1)">A-</view>
          <text class="step-val">{{ settings.fontSize }}</text>
          <view class="step-btn" :style="{ borderColor: theme.border }" @tap="changeFontSize(1)">A+</view>
        </view>
      </view>

      <!-- 排版：行距与边距 -->
      <view class="setting-row">
        <text class="row-label" :style="{ color: theme.secondaryText }">排版</text>
        <view class="row-control chip-group">
          <view
            v-for="preset in spacingPresets"
            :key="preset.label"
            class="chip-btn"
            :class="{ active: isPresetActive(preset) }"
            :style="chipStyle(isPresetActive(preset))"
            @tap="applyPreset(preset)"
          >
            {{ preset.label }}
          </view>
        </view>
      </view>

      <!-- 主题 -->
      <view class="setting-row">
        <text class="row-label" :style="{ color: theme.secondaryText }">主题</text>
        <view class="row-control theme-group">
          <view
            v-for="item in themeList"
            :key="item.id"
            class="theme-swatch"
            :class="{ active: settings.theme === item.id }"
            :style="{
              backgroundColor: item.bg,
              color: item.text,
              borderColor: settings.theme === item.id ? theme.accent : item.border
            }"
            @tap="update({ theme: item.id })"
          >
            {{ item.name }}
          </view>
        </view>
      </view>

      <!-- 翻页方式 -->
      <view class="setting-row">
        <text class="row-label" :style="{ color: theme.secondaryText }">翻页</text>
        <view class="row-control chip-group">
          <view
            v-for="mode in pageModes"
            :key="mode.id"
            class="chip-btn"
            :style="chipStyle(settings.pageTurnMode === mode.id)"
            @tap="update({ pageTurnMode: mode.id })"
          >
            {{ mode.label }}
          </view>
        </view>
      </view>

      <!-- 字体与简繁 -->
      <view class="setting-row">
        <text class="row-label" :style="{ color: theme.secondaryText }">字体</text>
        <view class="row-control chip-group">
          <view
            v-for="font in fontOptions"
            :key="font.id"
            class="chip-btn"
            :style="chipStyle(settings.fontFamily === font.id)"
            @tap="update({ fontFamily: font.id })"
          >
            {{ font.label }}
          </view>
          <view
            class="chip-btn"
            :style="chipStyle(settings.traditionalChinese)"
            @tap="update({ traditionalChinese: !settings.traditionalChinese })"
          >
            {{ settings.traditionalChinese ? '繁体开' : '简体' }}
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { READER_THEMES, type FontFamilyId, type PageTurnMode, type ReaderSettings, type ThemePalette } from '@/types/ebook'

const props = defineProps<{
  visible: boolean
  settings: ReaderSettings
  theme: ThemePalette
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'update', patch: Partial<ReaderSettings>): void
}>()

const themeList = Object.values(READER_THEMES)

const spacingPresets = [
  { label: '紧凑', lineHeight: 1.6, paragraphSpacing: 10, paddingX: 16 },
  { label: '适中', lineHeight: 1.85, paragraphSpacing: 14, paddingX: 22 },
  { label: '宽松', lineHeight: 2.15, paragraphSpacing: 20, paddingX: 28 }
]

const pageModes: { id: PageTurnMode; label: string }[] = [
  { id: 'slide', label: '左右平移' },
  { id: 'cover', label: '覆盖翻页' },
  { id: 'scroll', label: '上下滚动' }
]

const fontOptions: { id: FontFamilyId; label: string }[] = [
  { id: 'system', label: '系统' },
  { id: 'serif', label: '宋体' },
  { id: 'sans', label: '黑体' }
]

function update(patch: Partial<ReaderSettings>) {
  emit('update', patch)
}

function onBrightnessChange(e: any) {
  const val = Number(e?.detail?.value ?? 100)
  update({ brightness: Math.max(0.25, Math.min(1, val / 100)) })
}

function changeFontSize(delta: number) {
  const next = Math.max(14, Math.min(30, props.settings.fontSize + delta))
  update({ fontSize: next })
}

function isPresetActive(preset: (typeof spacingPresets)[number]): boolean {
  return Math.abs(props.settings.lineHeight - preset.lineHeight) < 0.08
}

function applyPreset(preset: (typeof spacingPresets)[number]) {
  update({
    lineHeight: preset.lineHeight,
    paragraphSpacing: preset.paragraphSpacing,
    paddingX: preset.paddingX
  })
}

function chipStyle(active: boolean) {
  return {
    borderColor: active ? props.theme.accent : props.theme.border,
    color: active ? props.theme.accent : props.theme.text,
    backgroundColor: active ? 'rgba(44, 95, 79, 0.1)' : 'transparent'
  }
}
</script>

<style lang="scss" scoped>
.sheet-mask {
  position: fixed;
  inset: 0;
  z-index: 110;
  background: rgba(0, 0, 0, 0.35);
  display: flex;
  align-items: flex-end;
}

.sheet-panel {
  width: 100%;
  border-radius: 32rpx 32rpx 0 0;
  padding: 18rpx 32rpx calc(36rpx + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: 24rpx;
  box-shadow: 0 -10rpx 32rpx rgba(0, 0, 0, 0.16);
}

.sheet-handle {
  width: 72rpx;
  height: 8rpx;
  border-radius: 4rpx;
  background: rgba(128, 128, 128, 0.3);
  align-self: center;
  margin-bottom: 4rpx;
}

.setting-row {
  display: flex;
  align-items: center;
  gap: 20rpx;
}

.row-label {
  width: 76rpx;
  font-size: 24rpx;
  flex-shrink: 0;
}

.row-control {
  flex: 1;
  min-width: 0;
}

.slider-wrap {
  display: flex;
  align-items: center;
  gap: 12rpx;
}

.flex-slider {
  flex: 1;
  margin: 0;
}

.mini-icon {
  font-size: 26rpx;
}

.val-text {
  width: 68rpx;
  text-align: right;
  font-size: 22rpx;
}

.stepper-row {
  display: flex;
  align-items: center;
  gap: 20rpx;
}

.step-btn {
  flex: 1;
  height: 64rpx;
  line-height: 64rpx;
  text-align: center;
  border: 1px solid transparent;
  border-radius: 32rpx;
  font-size: 28rpx;
  font-weight: 500;
}

.step-val {
  width: 64rpx;
  text-align: center;
  font-size: 28rpx;
  font-weight: 600;
}

.chip-group {
  display: flex;
  flex-wrap: wrap;
  gap: 14rpx;
}

.chip-btn {
  padding: 12rpx 24rpx;
  border-radius: 28rpx;
  border: 1px solid transparent;
  font-size: 24rpx;
}

.theme-group {
  display: flex;
  gap: 14rpx;
}

.theme-swatch {
  flex: 1;
  height: 64rpx;
  line-height: 64rpx;
  text-align: center;
  border-radius: 16rpx;
  border: 2px solid transparent;
  font-size: 22rpx;
  font-weight: 500;
}
</style>
