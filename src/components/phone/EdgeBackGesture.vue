<script setup>
import { shallowRef, watch } from 'vue'
import { clamp } from '../../utils/math'

const props = defineProps({
  surface: { type: Object, default: null },
  target: { type: String, default: null },
  showBubble: Boolean
})
const emit = defineEmits(['back', 'ai-companion'])

const EDGE_WIDTH = 22
const TOP_INSET = 64
const BOTTOM_INSET = 80
const SLOP = 8
const TRIGGER_DISTANCE = 29
const MOUSE_COMMIT_DISTANCE = 16
const HOVER_HOLD_DELAY = 280
const LOADING_DURATION = 420

const edgeStyle = {
  width: `${EDGE_WIDTH}px`,
  top: `${TOP_INSET}px`,
  bottom: `${BOTTOM_INSET}px`
}
const visual = shallowRef(null)
let drag = null
let suppressClick = false
let hoverTimer = null
let loadingTimer = null
let aiStage = null // null | 'loading' | 'ready'

function clearAiTimers() {
  if (hoverTimer) {
    clearTimeout(hoverTimer)
    hoverTimer = null
  }
  if (loadingTimer) {
    clearTimeout(loadingTimer)
    loadingTimer = null
  }
}

function onHover() {
  hoverTimer = null
  if (!drag?.captured) return
  aiStage = 'loading'
  if (visual.value) {
    visual.value = { ...visual.value, aiStage: 'loading' }
  }
  if (loadingTimer) clearTimeout(loadingTimer)
  loadingTimer = window.setTimeout(onLoadingComplete, LOADING_DURATION)
}

function onLoadingComplete() {
  loadingTimer = null
  if (!drag?.captured || aiStage !== 'loading') return
  aiStage = 'ready'
  if (visual.value) {
    visual.value = { ...visual.value, aiStage: 'ready' }
  }
  // 加载完成后无需等待松手，立即呼出 AI 伴随面板并收尾手势
  finishAi(true)
}

function start(event) {
  if (drag) {
    if (event.pointerType === 'touch' && !event.isPrimary) finish(false)
    return
  }
  suppressClick = false
  clearAiTimers()
  aiStage = null
  if (!props.target || !event.isPrimary || event.button !== 0) return

  const rect = props.surface.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  const width = props.surface.offsetWidth
  const height = props.surface.offsetHeight
  const scaleX = width / rect.width
  const scaleY = height / rect.height
  const x = (event.clientX - rect.left) * scaleX
  const y = (event.clientY - rect.top) * scaleY
  if (y < TOP_INSET || y > height - BOTTOM_INSET) return
  const currentEdgeWidth = event.pointerType === 'mouse' ? 28 : EDGE_WIDTH
  if (x < 0 || x > width || (x > currentEdgeWidth && x < width - currentEdgeWidth)) return

  const side = x <= currentEdgeWidth ? 'left' : 'right'
  drag = {
    id: event.pointerId,
    pointerType: event.pointerType,
    target: props.target,
    side,
    direction: side === 'left' ? 1 : -1,
    startX: event.clientX,
    startY: event.clientY,
    scaleX,
    scaleY,
    y,
    height,
    distance: 0,
    maxDistance: 0,
    inward: false,
    captured: false
  }
  window.addEventListener('pointermove', move, true)
  window.addEventListener('pointerup', release, true)
  window.addEventListener('pointercancel', cancel, true)
  window.addEventListener('touchmove', preventNativeSwipe, { capture: true, passive: false })
  window.addEventListener('blur', abort)
}

function distanceFrom(event) {
  return (event.clientX - drag.startX) * drag.scaleX * drag.direction
}

function move(event) {
  if (event.pointerId !== drag?.id) return
  if (event.pointerType === 'mouse' && event.buttons === 0) {
    finish(false)
    return
  }
  const distance = distanceFrom(event)
  const dy = (event.clientY - drag.startY) * drag.scaleY

  if (!drag.captured) {
    // 仅在明确为纵向滚动（纵向位移显著占优且达到滚动门槛）或反向向外滑出屏幕时退出
    if (distance <= -SLOP || (Math.abs(dy) >= 16 && Math.abs(dy) >= distance * 1.8) || (distance <= 0 && Math.abs(dy) >= SLOP)) {
      finish(false)
      return
    }
    // 允许自然拇指弧线倾角（横向达到起步阈值且不落后于纵向过多即可捕获）
    if (distance < SLOP || distance < Math.abs(dy) * 0.7) return
    drag.captured = true
    suppressClick = true
  }

  if (distance !== drag.distance) drag.inward = distance > drag.distance
  drag.distance = distance
  drag.maxDistance = Math.max(drag.maxDistance, distance)

  // 悬停检测逻辑：侧滑达到触发阈值并在此悬停
  if (distance >= TRIGGER_DISTANCE) {
    if (!aiStage && !hoverTimer) {
      hoverTimer = window.setTimeout(onHover, HOVER_HOLD_DELAY)
    }
  } else if (distance < TRIGGER_DISTANCE - 6) {
    clearAiTimers()
    if (aiStage) {
      aiStage = null
    }
  }

  // 拖动快速撤回边缘时取消手势与计时
  if (distance < 12) {
    clearAiTimers()
    aiStage = null
  }

  if (props.showBubble) {
    const commitThreshold = drag.pointerType === 'mouse' ? MOUSE_COMMIT_DISTANCE : TRIGGER_DISTANCE
    const reveal = clamp(distance / 17, 0, 1)
    const thresholdProgress = clamp((distance - 12) / (commitThreshold - 12), 0, 1)
    // The native outline narrows slightly as the arrow changes to the armed state.
    const body = reveal * (1 - 0.046 * thresholdProgress)
    const extension = 0.046 * clamp((distance - 77) / 102, 0, 1) ** 4
    visual.value = {
      side: drag.side,
      y: clamp(drag.y + clamp(dy * 0.24, -20, 20), TOP_INSET, drag.height - BOTTOM_INSET) - TOP_INSET,
      stretch: body + extension,
      opacity: clamp(distance / 16, 0, 1),
      arrow: clamp((distance - SLOP) / 8, 0, 1),
      armed: distance >= commitThreshold,
      aiStage,
      exit: null
    }
  }
  if (event.cancelable) event.preventDefault()
  event.stopPropagation()
}

function preventNativeSwipe(event) {
  // Keep native vertical scrolling available until a horizontal drag wins.
  if (drag?.captured && event.touches.length === 1 && event.cancelable) event.preventDefault()
}

function release(event) {
  if (event.pointerId !== drag?.id) return
  if (aiStage === 'ready') {
    finishAi(true)
    return
  }
  clearAiTimers()
  const distance = distanceFrom(event)
  const isMouse = drag.pointerType === 'mouse'
  const commitThreshold = isMouse ? MOUSE_COMMIT_DISTANCE : TRIGGER_DISTANCE
  // 纯距离判定返回，不受停留时间或瞬时速度影响；
  // 鼠标/触控板松手瞬间常有轻微回漂，只要曾拉过触发门槛且未拖回边缘取消区（>= 10px 且回漂 <= 12px）即认可提交
  const mouseArmedRelease = isMouse && drag.maxDistance >= commitThreshold && distance >= 10 && (drag.maxDistance - distance) <= 12
  finish(drag.captured && (distance >= commitThreshold || mouseArmedRelease))
}

function cancel(event) {
  if (event.pointerId === drag?.id) {
    clearAiTimers()
    aiStage = null
    finish(false)
  }
}

function abort() {
  clearAiTimers()
  aiStage = null
  finish(false)
  visual.value = null
}

function finish(commit) {
  clearAiTimers()
  aiStage = null
  const captured = drag?.captured
  const target = drag?.target
  drag = null
  window.removeEventListener('pointermove', move, true)
  window.removeEventListener('pointerup', release, true)
  window.removeEventListener('pointercancel', cancel, true)
  window.removeEventListener('touchmove', preventNativeSwipe, true)
  window.removeEventListener('blur', abort)
  if (captured && visual.value?.opacity) {
    visual.value = { ...visual.value, exit: commit ? 'confirmed' : 'cancelled' }
  } else if (captured) {
    visual.value = null
  }
  if (commit) emit('back', target)
}

function finishAi(commit) {
  clearAiTimers()
  const captured = drag?.captured
  drag = null
  window.removeEventListener('pointermove', move, true)
  window.removeEventListener('pointerup', release, true)
  window.removeEventListener('pointercancel', cancel, true)
  window.removeEventListener('touchmove', preventNativeSwipe, true)
  window.removeEventListener('blur', abort)
  if (captured && visual.value?.opacity) {
    visual.value = { ...visual.value, exit: commit ? 'confirmed' : 'cancelled' }
  } else if (captured) {
    visual.value = null
  }
  aiStage = null
  if (commit) emit('ai-companion')
}

function clearExit(event) {
  if (!event.pseudoElement && visual.value?.exit) visual.value = null
}

function onClick(event) {
  if (!suppressClick || event.detail === 0) return
  suppressClick = false
  event.preventDefault()
  event.stopPropagation()
}

watch(() => props.surface, (surface, _, onCleanup) => {
  if (!surface) return
  surface.addEventListener('pointerdown', start, true)
  surface.addEventListener('click', onClick, true)
  onCleanup(() => {
    surface.removeEventListener('pointerdown', start, true)
    surface.removeEventListener('click', onClick, true)
    abort()
  })
}, { immediate: true })

watch(() => props.target, () => {
  if (drag) abort()
})
</script>

<template>
  <div
    v-for="side in ['left', 'right']"
    :key="side"
    class="side-edge"
    :class="`side-edge--${side}`"
    :style="edgeStyle"
    aria-hidden="true"
  >
    <div
      v-if="visual?.side === side"
      class="edge-back-bubble"
      :class="{
        'is-armed': visual.armed,
        'is-leaving': visual.exit,
        'is-confirmed': visual.exit === 'confirmed',
        'is-ai-loading': visual.aiStage === 'loading',
        'is-ai-ready': visual.aiStage === 'ready'
      }"
      :data-side="side"
      data-testid="edge-back-bubble"
      :style="{
        top: `${visual.y}px`,
        '--stretch': visual.stretch,
        '--bubble-opacity': visual.opacity,
        '--arrow-opacity': visual.arrow
      }"
      @animationend.self="clearExit"
    >
      <span
        class="edge-back-chevron"
        :style="visual.aiStage ? { opacity: 0, pointerEvents: 'none' } : undefined"
      ></span>

      <!-- 悬停加载圈圈 -->
      <div
        v-if="visual.aiStage === 'loading'"
        class="edge-ai-spinner"
        data-testid="edge-ai-spinner"
      >
        <svg viewBox="0 0 24 24" class="edge-ai-spinner-svg">
          <circle class="spinner-track" cx="12" cy="12" r="8" fill="none" stroke="rgba(255, 255, 255, 0.28)" stroke-width="2" />
          <circle class="spinner-head" cx="12" cy="12" r="8" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" />
        </svg>
      </div>

      <!-- 加载完成后替换为 AI 星星图标 -->
      <div
        v-else-if="visual.aiStage === 'ready'"
        class="edge-ai-star"
        data-testid="edge-ai-star"
      >
        <svg viewBox="0 0 24 24" class="edge-ai-star-svg">
          <path d="M12 2L14.39 9.61L22 12L14.39 14.39L12 22L9.61 14.39L2 12L9.61 9.61L12 2z" fill="#FFFFFF" />
        </svg>
      </div>
    </div>
  </div>
</template>

<style scoped>
.side-edge {
  position: absolute;
  z-index: var(--z-home-indicator);
  pointer-events: none;
}

.side-edge--left { left: 0; }
.side-edge--right { right: 0; }

.edge-back-bubble {
  --exit-duration: 180ms;
  --exit-easing: cubic-bezier(0.25, 0.72, 0.32, 1);
  position: absolute;
  left: 0;
  width: 29.8px;
  height: 128.32px;
  transform: translateY(-50%);
  opacity: var(--bubble-opacity);
}

.side-edge--right .edge-back-bubble {
  --arrow-direction: -1;
  left: auto;
  right: 0;
  transform: translateY(-50%) scaleX(-1);
}

.edge-back-bubble::before {
  content: '';
  position: absolute;
  inset: 0;
  /* Infinix X6878, 1208px reference frame normalized to the 360px canvas. */
  clip-path: path('M 0 3.77 C 0 22.73 29.8 40.24 29.8 64.16 C 29.8 88.08 0 105.59 0 124.55 Z');
  background: #333;
  transform: scaleX(var(--stretch));
  transform-origin: left center;
  transition: clip-path 90ms ease-out, background 160ms ease-out, box-shadow 160ms ease-out;
}

.edge-back-bubble.is-armed::before {
  clip-path: path('M 0 0 C 0 19.85 29.8 38.83 29.8 64.16 C 29.8 89.49 0 108.47 0 128.32 Z');
}

.edge-back-bubble.is-ai-loading::before {
  background: #272c36;
}

.edge-back-bubble.is-ai-ready::before {
  background: linear-gradient(135deg, #222b3b 0%, #151b27 100%);
  box-shadow: 0 0 12px rgba(100, 160, 255, 0.42);
}

.edge-back-chevron {
  position: absolute;
  top: 50%;
  left: 0;
  width: 9.83px;
  height: 16.09px;
  background: #d8d8d8;
  clip-path: polygon(89% 11.1%, 100% 18.5%, 36% 50%, 100% 81.5%, 89% 88.9%, 0 50%);
  transform: translate(calc(14.9px * var(--stretch) - 50%), -50%) scaleX(var(--arrow-direction, 1));
  opacity: var(--arrow-opacity);
  transition: clip-path 90ms ease-out, opacity 120ms ease-out;
}

.edge-back-bubble.is-armed .edge-back-chevron {
  clip-path: polygon(73.75% 0, 89.57% 7%, 32.59% 50%, 89.57% 93%, 73.75% 100%, 10.43% 50%);
}

.edge-back-bubble.is-ai-loading .edge-back-chevron,
.edge-back-bubble.is-ai-ready .edge-back-chevron {
  opacity: 0 !important;
  visibility: hidden;
  transition: none;
}

.edge-ai-spinner,
.edge-ai-star {
  position: absolute;
  top: 50%;
  left: 0;
  width: 17px;
  height: 17px;
  transform: translate(calc(14.9px * var(--stretch) - 50%), -50%) scaleX(var(--arrow-direction, 1));
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.edge-ai-spinner-svg {
  width: 100%;
  height: 100%;
  animation: edge-ai-spin 0.65s linear infinite;
}

.spinner-head {
  stroke-dasharray: 26 50;
  stroke-dashoffset: 0;
  animation: edge-ai-spinner-fill 0.42s cubic-bezier(0.2, 0.8, 0.25, 1) forwards;
}

@keyframes edge-ai-spin {
  100% { transform: rotate(360deg); }
}

@keyframes edge-ai-spinner-fill {
  0% { stroke-dasharray: 4 50; }
  100% { stroke-dasharray: 46 50; }
}

.edge-ai-star {
  animation: edge-ai-star-pop 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards;
}

.edge-ai-star-svg {
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 0 3px rgba(255, 255, 255, 0.85)) drop-shadow(0 0 8px rgba(90, 160, 255, 0.65));
}

@keyframes edge-ai-star-pop {
  0% {
    transform: translate(calc(14.9px * var(--stretch) - 50%), -50%) scaleX(var(--arrow-direction, 1)) scale(0);
    opacity: 0;
  }
  70% {
    transform: translate(calc(14.9px * var(--stretch) - 50%), -50%) scaleX(var(--arrow-direction, 1)) scale(1.2);
    opacity: 1;
  }
  100% {
    transform: translate(calc(14.9px * var(--stretch) - 50%), -50%) scaleX(var(--arrow-direction, 1)) scale(1);
    opacity: 1;
  }
}

.edge-back-bubble.is-confirmed { --exit-duration: 125ms; }

.edge-back-bubble.is-leaving {
  animation: edge-back-fade var(--exit-duration) ease-out forwards;
}

.edge-back-bubble.is-leaving::before {
  animation: edge-back-collapse var(--exit-duration) var(--exit-easing) forwards;
}

.edge-back-bubble.is-leaving .edge-back-chevron {
  animation: edge-back-chevron-exit var(--exit-duration) var(--exit-easing) forwards;
}

.edge-back-bubble.is-leaving .edge-ai-spinner,
.edge-back-bubble.is-leaving .edge-ai-star {
  animation: edge-ai-icon-exit var(--exit-duration) var(--exit-easing) forwards;
}

@keyframes edge-back-fade { to { opacity: 0; } }
@keyframes edge-back-collapse { to { transform: scaleX(0); } }
@keyframes edge-back-chevron-exit {
  to { transform: translate(-50%, -50%) scaleX(var(--arrow-direction, 1)); opacity: 0; }
}
@keyframes edge-ai-icon-exit {
  to { transform: translate(-50%, -50%) scaleX(var(--arrow-direction, 1)) scale(0.6); opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .edge-back-bubble::before,
  .edge-back-chevron { transition: none; }
  .edge-back-bubble.is-leaving { --exit-duration: 65ms; }
  .edge-back-bubble.is-leaving::before,
  .edge-back-bubble.is-leaving .edge-back-chevron { animation: none; }
  .edge-ai-spinner-svg,
  .spinner-head,
  .edge-ai-star { animation: none; }
}
</style>
