<template>
  <!--
    加号（描边）—— 尺寸按语义分三档，调用方只选档：
      fab    26 / 2    新建会话浮动按钮
      field  24 / 1.7  输入栏、新建页的加号
      row    21 / 2.2  列表行 / 模式页的「添加」
  -->
  <svg
    :width="dims.size"
    :height="dims.size"
    viewBox="0 0 24 24"
    fill="none"
    :stroke="color"
    :stroke-width="dims.sw"
    stroke-linecap="round"
  >
    <path d="M12 5v14M5 12h14" />
  </svg>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  /** fab = 浮动按钮 · field = 输入栏 · row = 列表行 */
  variant: { type: String, default: 'row' },
  color: { type: String, default: 'currentColor' }
})

const STANDARD = {
  fab: { size: 26, sw: 2 },
  field: { size: 24, sw: 1.7 },
  row: { size: 21, sw: 2.2 }
}

const dims = computed(() => STANDARD[props.variant] || STANDARD.row)
</script>
