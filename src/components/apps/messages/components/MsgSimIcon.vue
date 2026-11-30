<template>
  <!--
    SIM 卡图标（全仓统一）：外框右上折角 + 底部一条圆角横条。

    ⚠️ 按真机 spec/captures 的 sim 参考图重画：中间**不是 2×2 芯片格**，
    只有底部一条横向胶囊。之前统一时抄成四格，2026-11-30 由 Ricky 指出后改回。

    两档，尺寸写死在控件里（不开放 size）：
      bar  22px  对话输入栏、新建短信
      row  26px  SIM 卡短信页、XMessage 页
  -->
  <svg :width="dims.size" :height="dims.size" viewBox="0 0 24 24" fill="none" :stroke="color" :stroke-width="dims.sw" stroke-linejoin="round">
    <path d="M6.6 3.6h7.6l4.4 4.4v12.2c0 .9-.7 1.6-1.6 1.6H6.6c-.9 0-1.6-.7-1.6-1.6V5.2c0-.9.7-1.6 1.6-1.6z" />
    <!-- 底部横条：实心圆角胶囊，居中、靠下（与真机位置一致） -->
    <rect x="10" y="17.2" width="5.2" height="2.2" rx="1.1" :fill="color" stroke="none" />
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
  bar: { size: 22, sw: 1.9 },
  row: { size: 26, sw: 1.9 }
}

const dims = computed(() => STANDARD[props.variant] || STANDARD.bar)
</script>
