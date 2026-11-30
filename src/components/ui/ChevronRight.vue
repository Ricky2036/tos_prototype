<template>
  <!--
    右箭头 —— 全仓唯一来源。

    两种标准形态，调用方只选形态、不传尺寸（尺寸写死在控件里，避免各处又调歪）：
      variant="row"     列表行右侧箭头 18px / 2.13 描边（默认，覆盖设置 / 电话 / 模式 / 时钟）
      variant="inline"  文本内联小箭头 12px / 2.2 描边（如分享面板「隐私保护已开启 >」）

    历史：同一台设备上曾出现 7×12 与 24×24 两套网格各写一份，导致设置页箭头小细、
    电话设置箭头大粗。134 处已全部换成本组件（2026-11-28），尺寸收口到上面两档（11-29）。
  -->
  <!--
    负右外边距：24 网格里箭头墨迹只占 x 9→15（加圆头描边约 8.2→15.8），
    盒子右边有 24-15.8=8.2/24 的空白。不抵消掉的话，换成方形盒子后箭头会整体内缩
    （18px 档内缩 6.15px），视觉上就不再贴列表右缘 —— 2026-11-30 Ricky 报的
    「设置界面箭头没对齐」就是这个。marginRight 让墨迹右缘回到原位。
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
    :style="{ marginRight: `-${(dims.size * 8.2 / 24).toFixed(2)}px` }"
  >
    <path d="M9 18l6-6-6-6" />
  </svg>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  /** row = 列表行（18px）· inline = 文本内联（12px） */
  variant: { type: String, default: 'row' },
  color: { type: String, default: 'currentColor' }
})

const STANDARD = {
  row: { size: 18, sw: 2.13 },
  inline: { size: 12, sw: 2.2 }
}

const dims = computed(() => STANDARD[props.variant] || STANDARD.row)
</script>
