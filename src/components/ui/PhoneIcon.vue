<template>
  <!--
    听筒（填充式）—— 尺寸按语义分四档，调用方只选档：
      action  18  左滑「呼叫」、联系人行
      row     20  详情菜单行、搜索行
      dial    30  拨号盘呼叫键
      hangup  34  通话中挂断（配 rotate 135°，由调用方加 style）
  -->
  <svg :width="dims.size" :height="dims.size" viewBox="0 0 24 24" :fill="color" :style="style">
    <path d="M20.01 15.38c-1.23 0-2.42-.2-3.53-.56a.977.977 0 00-1.01.24l-2.2 2.2a15.047 15.047 0 01-6.59-6.59l2.2-2.21a.96.96 0 00.25-1.01A11.36 11.36 0 018.57 3.9c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1 0 9.39 7.61 17 17 17 .55 0 1-.45 1-1v-3.52c0-.55-.45-1-.99-1z" />
  </svg>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  /** action = 左滑/联系人行 · row = 详情与搜索行 · dial = 拨号键 · hangup = 挂断 */
  variant: { type: String, default: 'row' },
  color: { type: String, default: 'currentColor' },
  style: { type: [String, Object], default: '' }
})

const STANDARD = {
  action: { size: 18 },
  row: { size: 20 },
  dial: { size: 30 },
  hangup: { size: 34 }
}

const dims = computed(() => STANDARD[props.variant] || STANDARD.row)
</script>
