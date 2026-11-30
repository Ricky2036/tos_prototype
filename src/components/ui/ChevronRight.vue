<template>
  <!--
    方向箭头 —— 全仓唯一来源（文件名沿用历史，实际支持四个方向）。

    ⚠️ 铁律：**盒子尺寸 = 图标视觉尺寸**。
    24 网格里箭头墨迹只占 6×12，盒子四周如果留白，左侧会撑大「文案→箭头」的间距、
    右侧又得用负 margin 去补 —— 两头打补丁。所以 viewBox 裁到「墨迹 + 描边」的包围盒，
    width/height 直接等于视觉尺寸，间距全交给容器的 gap / padding。

      variant="row"     列表行：视觉宽 6.1（墨迹 4.5 + 线宽 1.6）
      variant="inline"  文本内联：视觉宽 4.1（墨迹 3.0 + 线宽 1.1）
      direction          right / left / down / up
  -->
  <svg
    :width="dims.w"
    :height="dims.h"
    :viewBox="dims.vb"
    fill="none"
    :stroke="color"
    :stroke-width="dims.sw"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path :d="dims.d" />
  </svg>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  /** row = 列表行（视觉宽 6.1）· inline = 文本内联（视觉宽 4.1） */
  variant: { type: String, default: 'row' },
  /** right / left / down / up */
  direction: { type: String, default: 'right' },
  color: { type: String, default: 'currentColor' }
})

// 包围盒：墨迹 6×12 + 描边 2.13 外扩 1.065 → 8.13×14.13（含线帽）
const VB_H = '7.935 4.935 8.13 14.13'
const VB_V = '4.935 7.935 14.13 8.13'

const PATHS = {
  right: { vb: VB_H, d: 'M9 18l6-6-6-6', w: 6.1, h: 10.6 },
  left: { vb: VB_H, d: 'M15 18l-6-6 6-6', w: 6.1, h: 10.6 },
  down: { vb: VB_V, d: 'M6 9l6 6 6-6', w: 10.6, h: 6.1 },
  up: { vb: VB_V, d: 'M18 15l-6-6-6 6', w: 10.6, h: 6.1 }
}

const dims = computed(() => {
  const base = PATHS[props.direction] || PATHS.right
  if (props.variant === 'inline') {
    const scale = 4.1 / base.w
    return { ...base, w: 4.1, h: +(base.h * scale).toFixed(2), sw: 2.2 }
  }
  return { ...base, sw: 2.13 }
})
</script>
