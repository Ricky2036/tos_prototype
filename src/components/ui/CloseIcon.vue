<template>
  <!-- 关闭 ×（描边）—— 尺寸写死 20 / 2.2，调用方只传颜色 -->
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    :stroke="color"
    stroke-width="2.2"
    stroke-linecap="round"
  >
    <path d="M18 6L6 18M6 6l12 12" />
  </svg>
</template>

<script setup>
defineProps({
  color: { type: String, default: 'currentColor' }
})
</script>
