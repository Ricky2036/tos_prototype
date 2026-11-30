<template>
  <!--
    搜索放大镜 —— 全仓唯一来源。
    铁律同 ChevronRight：**盒子 = 图标视觉尺寸**（viewBox 裁到墨迹 + 描边），
    间距只由容器 gap / padding 决定，组件内不留透明空白。
      inline  14（行内小搜索）· field 17（搜索框）· large 33（空状态大图）
  -->
  <svg
    :width="dims.w"
    :height="dims.w"
    viewBox="2 2 20.1 20.1"
    fill="none"
    :stroke="color"
    :stroke-width="dims.sw"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </svg>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  variant: { type: String, default: 'field' },
  color: { type: String, default: 'currentColor' }
})

// sw 按 viewBox 20.1 反算，保证视觉线宽 1.6（large 档 3.0）
const STANDARD = {
  inline: { w: 14, sw: 2.3 },
  field: { w: 17, sw: 1.9 },
  large: { w: 33, sw: 1.83 }
}

const dims = computed(() => STANDARD[props.variant] || STANDARD.field)
</script>
