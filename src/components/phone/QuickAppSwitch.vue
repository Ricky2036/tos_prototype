<script setup>
import { computed, nextTick, onBeforeUnmount, provide, ref, watch } from 'vue'
import { getApp } from '../../config/apps'
import { useControlStore } from '../../stores/controlStore'
import { usePrivacyStore } from '../../stores/privacyStore'
import { useShareStore } from '../../stores/shareStore'
import { useSystemStore } from '../../stores/systemStore'
import { createVelocityTracker } from '../../utils/math'
import { screenRef } from '../../utils/screenRef'
import { resolveAppComponent } from '../apps/registry'

const DWELL_DISTANCE = 72
const DWELL_SLOP = 8
const DWELL_MS = 320
const ROUNDING_DISTANCE = 48
const SETTLE_MS = 220
const SETTLE_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

const system = useSystemStore()
const control = useControlStore()
const privacy = usePrivacyStore()
const share = useShareStore()
provide('appPreview', true)

const card = ref(null)
const previewId = ref(null)
const previewX = ref(0)
const cornerProgress = ref(0)
const previewApp = computed(() => getApp(previewId.value))
let gesture = null
let dwellTimer
let switchOrder = []
let lastRecent = null

const eligible = computed(() =>
  system.screenOn && system.baseLayer !== 'lock' && !system.appSwitcherOpen &&
  system.switcherProgress === 0 && !system.anyOverlayOpen() && !share.isOpen && !privacy.settingsPage &&
  !control.oneHandedEditing && !control.oneHandedGestureActive && !control.powerMenuOpen &&
  !control.volumePanelOpen && !control.flashlightPanelOpen && control.sideVolumeMode === 'hidden' &&
  privacy.page !== 'detail'
)
const canDwell = computed(() =>
  control.oneHandedGestureEnabled && control.oneHandedGestureMode !== 'top' && !control.oneHanded
)

function canStart() {
  return eligible.value && !gesture && (system.recentApps.length > 0 || canDwell.value) &&
    (system.baseLayer === 'home' || Boolean(screenRef.el?.querySelector('.app-window[data-phase="open"]')))
}

function clearDwell() {
  clearTimeout(dwellTimer)
  dwellTimer = undefined
}

function reset(g = gesture) {
  if (!g || gesture !== g) return
  clearDwell()
  for (const animation of g.animations) animation.cancel()
  if (g.source) {
    g.source.style.translate = g.sourceTranslate
    g.source.style.clipPath = g.sourceClipPath
  }
  gesture = null
  previewId.value = null
}

function retargetDwell(g, dx) {
  if (!canDwell.value || Math.abs(dx) < DWELL_DISTANCE) {
    clearDwell()
    return
  }
  if (dwellTimer && Math.abs(dx - g.dwellAnchor) <= DWELL_SLOP) return
  clearDwell()
  g.dwellAnchor = dx
  dwellTimer = setTimeout(() => {
    if (gesture !== g || g.settling || !eligible.value || !canDwell.value) return
    control.activateOneHanded(dx < 0 ? 'left' : 'right')
    settle(g, false)
  }, DWELL_MS)
}

const px = (x) => `${x}px 0px`
const roundedClip = (progress) => `inset(0 round calc(var(--screen-radius) * ${progress}))`

function move(clientDx) {
  if (!gesture) {
    if (!canStart()) return
    const screen = screenRef.el
    const width = screen?.offsetWidth
    if (!width) return
    if (lastRecent !== system.recentApps) switchOrder = [...system.recentApps]
    const source = screen.querySelector('.app-window[data-phase="open"]')
    gesture = {
      appId: system.activeAppId,
      source,
      sourceTranslate: source?.style.translate,
      sourceClipPath: source?.style.clipPath,
      width,
      scale: screen.getBoundingClientRect().width / width || 1,
      dx: 0,
      sourceX: 0,
      sign: 0,
      target: null,
      animations: [],
      velocity: createVelocityTracker()
    }
  }
  const g = gesture
  if (g.settling) return
  const dx = Math.max(-g.width, Math.min(clientDx / g.scale, g.width))
  g.velocity.add(dx)
  g.dx = dx
  g.sign = Math.sign(dx)
  const index = switchOrder.indexOf(g.appId)
  g.target = g.sign && (index >= 0 ? switchOrder[index + g.sign] : g.sign > 0 && switchOrder[0])
  g.sourceX = g.target ? dx : dx * 0.24
  cornerProgress.value = Math.min(1, Math.abs(dx) / ROUNDING_DISTANCE)
  if (g.source) {
    g.source.style.translate = px(g.sourceX)
    g.source.style.clipPath = roundedClip(cornerProgress.value)
  }
  previewX.value = dx - g.sign * (g.width + 8)
  previewId.value = g.target || null
  retargetDwell(g, dx)
}

function release(cancelled) {
  const g = gesture
  if (!g || g.settling) return
  const velocity = g.velocity.velocity()
  const commit = !cancelled && eligible.value && g.target &&
    (Math.abs(g.dx) >= g.width * 0.24 || (Math.abs(g.dx) >= 22 && velocity * g.sign > 0.55))
  settle(g, Boolean(commit))
}

async function settle(g, commit) {
  if (g.settling) return
  clearDwell()
  g.settling = true
  await nextTick()
  if (gesture !== g) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const preview = previewId.value ? card.value : null
  const offscreen = g.sign * (g.width + 8)
  const clip = roundedClip(cornerProgress.value)
  const animate = (element, from, to, fullscreen) => {
    if (!element || reduce) return
    g.animations.push(element.animate(
      [
        { translate: px(from), clipPath: clip },
        { translate: px(to), clipPath: fullscreen ? roundedClip(0) : clip }
      ],
      { duration: SETTLE_MS, easing: SETTLE_EASE, fill: 'both' }
    ))
  }

  animate(g.source, g.sourceX, commit ? offscreen : 0, !commit)
  animate(preview, previewX.value, commit ? 0 : -offscreen, commit)
  await Promise.all(g.animations.map((animation) => animation.finished.catch(() => {})))
  if (gesture !== g) return

  if (!commit || !eligible.value || !system.recentApps.includes(g.target)) {
    reset(g)
    return
  }

  // Hold the incoming card in place while the real application becomes ready.
  previewX.value = 0
  cornerProgress.value = 0
  g.committing = true
  system.resumeApp(g.target)
  lastRecent = system.recentApps
  const deadline = performance.now() + 800
  const revealApp = () => {
    if (gesture !== g) return
    const app = screenRef.el?.querySelector('.app-window[data-phase="open"][data-content-ready="true"]')
    if (app?.dataset.appId === g.target || performance.now() >= deadline) reset(g)
    else requestAnimationFrame(revealApp)
  }
  requestAnimationFrame(revealApp)
}

watch([eligible, () => system.activeAppId, () => system.recentApps], ([allowed, appId, recent]) => {
  const g = gesture
  if (!allowed || (g && (g.committing ? appId !== g.target : appId !== g.appId))) reset(g)
  if (recent !== lastRecent) {
    switchOrder = [...recent]
    lastRecent = recent
    if (g && !g.committing) reset(g)
  }
})
watch(canDwell, (allowed) => { if (!allowed) clearDwell() })
onBeforeUnmount(() => reset())

defineExpose({ canStart, move, release })
</script>

<template>
  <div
    v-if="previewId"
    ref="card"
    class="quick-switch-card"
    :data-app-id="previewId"
    :style="{ translate: px(previewX), clipPath: roundedClip(cornerProgress), background: previewApp?.gradient }"
    inert
    aria-hidden="true"
  >
    <component :is="resolveAppComponent(previewId)" :key="previewId" :app="previewApp" />
  </div>
</template>

<style scoped>
.quick-switch-card {
  position: absolute;
  inset: 0;
  z-index: calc(var(--z-app-window) + 1);
  overflow: hidden;
  background: var(--bg-grouped, #f2f2f7);
  pointer-events: none;
}
</style>
