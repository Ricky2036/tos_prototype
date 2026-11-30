<template>
  <!--
    删除图标（描边垃圾桶：盖子 + 桶身 + 提手 + 桶内两条竖线）—— 全仓唯一来源。

    尺寸按语义分三档，调用方只选档、不传像素（开放 size 就一定有人传歪）：
      action  18 / 2.2  滑动露出的删除按钮、多选删除栏（红底白图标或浅底黑图标）
      circle  20 / 1.8  磨砂圆钮（通知中心清空、锁屏、灵动岛、最近任务）
      menu    16 / 2    详情页菜单行（红字 + 小图标）
  -->
  <svg
    :width="dims.size"
    :height="dims.size"
    viewBox="0 0 24 24"
    fill="none"
    :stroke="color"
    :stroke-width="dims.sw"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path d="M3 6h18" />
    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    <line x1="10" y1="11" x2="10" y2="17" />
    <line x1="14" y1="11" x2="14" y2="17" />
  </svg>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  /** action = 滑动/多选按钮 · circle = 圆钮 · menu = 详情菜单行 */
  variant: { type: String, default: 'action' },
  color: { type: String, default: 'currentColor' }
})

const STANDARD = {
  action: { size: 18, sw: 2.2 },
  circle: { size: 20, sw: 1.8 },
  menu: { size: 16, sw: 2 }
}

const dims = computed(() => STANDARD[props.variant] || STANDARD.action)
</script>
