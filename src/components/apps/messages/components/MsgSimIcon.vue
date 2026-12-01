<template>
  <!--
    SIM 卡图标（全仓统一）：外框右上折角 + 底部一条圆角横条。

    ⚠️ 尺寸按真机实测比例（spec/captures 的 sim 参考图，像素统计）：
      外框 宽:高 = 0.75（不是窄长条）· 折角占高 19% · 横条占内宽 44%、
      横条中心在图标高度的 79% 处、水平居中。

    两档，尺寸写死在控件里：bar 22（输入栏/新建短信）· row 26（SIM 卡页/XMessage）
  -->
  <svg :width="dims.size" :height="dims.size" viewBox="0 0 24 24" fill="none" :stroke="color" :stroke-width="dims.sw" stroke-linejoin="round">
    <!-- 外框：x 6.6→18.6（宽 12）· y 4→20（高 16）· 右上折角 4.1 · 圆角 1.6 -->
    <path d="M6.6 5.6c0-.9.7-1.6 1.6-1.6h6.3l4.1 4.1v10.3c0 .9-.7 1.6-1.6 1.6H8.2c-.9 0-1.6-.7-1.6-1.6z" />
    <!-- 底部横条：占内宽 44%，中心在 79% 高处，水平居中 -->
    <rect x="9.7" y="15.7" width="5.8" height="1.8" rx="0.9" :fill="color" stroke="none" />
  </svg>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  /** bar = 输入栏 22 · row = 设置/列表行 26 */
  variant: { type: String, default: 'bar' },
  color: { type: String, default: '#1E1E20' }
})

const STANDARD = {
  bar: { size: 22, sw: 1.4 },
  row: { size: 26, sw: 1.4 }
}

const dims = computed(() => STANDARD[props.variant] || STANDARD.bar)
</script>
