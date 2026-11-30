<template>
  <!--
    选择器指示器（上下双向箭头）—— 与 ChevronRight 同一套规矩：
    **盒子尺寸 = 图标视觉尺寸**（viewBox 裁到墨迹 + 描边），
    所以右侧辅助文案（如「中国电信」）与它的间距只由容器 gap 决定，不吃盒子空白。
    视觉线宽 1.6，与 ChevronRight 一致。
  -->
  <svg
    width="7.6"
    height="11.6"
    viewBox="2.2 1.2 7.6 11.6"
    fill="none"
    :stroke="color"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path d="M3 5l3-3 3 3M3 9l3 3 3-3" />
  </svg>
</template>

<script setup>
defineProps({
  color: { type: String, default: '#8E8E93' }
})
</script>
