<template>
  <!--
    播放三角（实心）—— 盒子 = 图标本身（viewBox 裁到墨迹 11×14，无描边）。
      sm 18 · md 22 · lg 34
  -->
  <svg :width="dims.w" :height="dims.h" viewBox="8 5 11 14" :fill="color">
    <path d="M8 5v14l11-7z" />
  </svg>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  variant: { type: String, default: 'md' },
  color: { type: String, default: 'currentColor' }
})

const STANDARD = {
  sm: { w: 18, h: 22.9 },
  md: { w: 22, h: 28 },
  lg: { w: 34, h: 43.3 }
}

const dims = computed(() => STANDARD[props.variant] || STANDARD.md)
</script>
