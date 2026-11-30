<template>
  <!--
    右箭头 —— 全仓唯一来源。

    ⚠️ 关键实现约束：**盒子尺寸 = 图标视觉尺寸**。
    24 网格里箭头墨迹只占 x 9→15、y 6→18，四周还有大片空白。如果盒子保持 18×18，
    那么盒子内部左侧会留 6.75px 空白 —— 表格右侧的辅助文案（如「无 SIM 卡」「+86 …」）
    与箭头的间距就会被撑大；右侧同理需要负边距去补。两边都要打补丁，说明路子错了。
    所以这里把 viewBox 裁到「墨迹 + 描边」的范围（8.13 × 14.13），盒子直接等于图标本身，
    间距完全由容器的 gap / padding 决定，不再需要任何补偿。

    两档标准形态，尺寸写死在控件里，调用方只选档：
      variant="row"     列表行右侧箭头：视觉总宽 6.1（墨迹 4.5 + 线宽 1.6）
      variant="inline"  文本内联小箭头：视觉总宽 4.1（墨迹 3.0 + 线宽 1.1）
  -->
  <svg
    :width="dims.w"
    :height="dims.h"
    viewBox="7.935 4.935 8.13 14.13"
    fill="none"
    :stroke="color"
    :stroke-width="dims.sw"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path d="M9 18l6-6-6-6" />
  </svg>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  /** row = 列表行（视觉宽 6.1）· inline = 文本内联（视觉宽 4.1） */
  variant: { type: String, default: 'row' },
  color: { type: String, default: 'currentColor' }
})

/**
 * w / h：盒子尺寸（= 墨迹 + 描边）
 * sw：viewBox 内的描边值，与缩放比配合后正好落在 1.6 / 1.1 的视觉线宽
 */
const STANDARD = {
  row: { w: 6.1, h: 10.6, sw: 2.13 },
  inline: { w: 4.1, h: 7.13, sw: 2.2 }
}

const dims = computed(() => STANDARD[props.variant] || STANDARD.row)
</script>
