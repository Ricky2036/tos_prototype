<template>
  <!--
    勾选 ✓ —— 全仓唯一来源。盒子 = 图标视觉尺寸（viewBox 裁到墨迹 + 描边）。
      sm 10（小标签/下拉项）· md 14（列表勾选）· lg 15.5（大行/多选）
  -->
  <svg
    :width="dims.w"
    :height="dims.h"
    viewBox="2.8 4.8 18.4 13.4"
    fill="none"
    :stroke="color"
    :stroke-width="dims.sw"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  variant: { type: String, default: 'md' },
  color: { type: String, default: 'currentColor' }
})

const STANDARD = {
  sm: { w: 10, h: 7.3, sw: 4.78 },
  md: { w: 14, h: 10.2, sw: 3.42 },
  lg: { w: 15.5, h: 11.3, sw: 3.09 }
}

const dims = computed(() => STANDARD[props.variant] || STANDARD.md)
</script>
