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

const incoming = ref(null)
const handoff = ref(null)
const panels = computed(() => [handoff.value, incoming.value].filter(Boolean))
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
  return eligible.value && (!gesture || gesture.settling) &&
    (system.recentApps.length > 0 || canDwell.value) &&
    (system.baseLayer === 'home' || handoff.value?.el || gesture?.settling ||
      Boolean(screenRef.el?.querySelector('.app-window[data-phase="open"]')))
}

function clearDwell() {
  clearTimeout(dwellTimer)
  dwellTimer = undefined
}

function reset(g = gesture) {
  if (!g || gesture !== g) return
  clearDwell()
  for (const animation of g.animations) animation.cancel()
  if (g.front) {
    g.front.x = 0
    g.front.corner = 0
  } else if (g.source) {
    g.source.style.translate = g.sourceTranslate
    g.source.style.clipPath = g.sourceClipPath
  }
  gesture = null
  incoming.value = null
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

function begin() {
  if (!canStart()) return
  // A new horizontal gesture can take over the preview before the live app is ready.
  if (gesture?.commit) completeSwitch(gesture, true)
  else reset()

  const screen = screenRef.el
  const width = screen?.offsetWidth
  if (!width) return
  if (lastRecent !== system.recentApps) switchOrder = [...system.recentApps]
  const front = handoff.value
  const source = front?.el || screen.querySelector('.app-window[data-phase="open"]')
  gesture = {
    appId: system.activeAppId,
    source,
    front,
    sourceTranslate: source?.style.translate,
    sourceClipPath: source?.style.clipPath,
    baseX: front?.x || 0,
    baseCorner: front?.corner || 0,
    width,
    scale: screen.getBoundingClientRect().width / width || 1,
    dx: 0,
    sourceX: 0,
    corner: 0,
    sign: 0,
    target: null,
    animations: [],
    velocity: createVelocityTracker()
  }
}

function move(clientDx) {
  const g = gesture
  if (!g || g.settling) return
  const dx = Math.max(-g.width, Math.min(clientDx / g.scale, g.width))
  g.velocity.add(dx)
  g.dx = dx
  g.sign = Math.sign(dx)
  const index = switchOrder.indexOf(g.appId)
  g.target = (g.sign && (index >= 0 ? switchOrder[index + g.sign] : g.sign > 0 && switchOrder[0])) || null
  g.sourceX = g.baseX + (g.target ? dx : dx * 0.24)
  g.corner = Math.max(g.baseCorner, Math.min(1, Math.abs(dx) / ROUNDING_DISTANCE))
  if (g.front) {
    g.front.x = g.sourceX
    g.front.corner = g.corner
  } else if (g.source) {
    g.source.style.translate = px(g.sourceX)
    g.source.style.clipPath = roundedClip(g.corner)
  }
  if (incoming.value?.id !== g.target) {
    incoming.value = g.target ? { id: g.target, app: getApp(g.target), x: 0, corner: 0 } : null
  }
  if (incoming.value) {
    incoming.value.x = g.sourceX - g.sign * (g.width + 8)
    incoming.value.corner = g.corner
  }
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
  g.commit = commit
  await nextTick()
  if (gesture !== g) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const offscreen = g.sign * (g.width + 8)
  const clip = roundedClip(g.corner)
  const animate = (element, from, to, fullscreen) => {
    if (!element || reduce) return
    const animation = element.animate(
      [
        { translate: px(from), clipPath: clip },
        { translate: px(to), clipPath: fullscreen ? roundedClip(0) : clip }
      ],
      { duration: SETTLE_MS, easing: SETTLE_EASE, fill: 'both' }
    )
    g.animations.push(animation)
    return animation
  }

  animate(g.source, g.sourceX, commit ? offscreen : 0, !commit)
  const preview = incoming.value
  if (preview) g.previewAnimation = animate(preview.el, preview.x, commit ? 0 : -offscreen, commit)
  await Promise.all(g.animations.map((animation) => animation.finished.catch(() => {})))
  if (gesture !== g) return
  if (commit) completeSwitch(g)
  else reset(g)
}

function completeSwitch(g, interrupted = false) {
  const panel = incoming.value
  if (!panel || !eligible.value || !system.recentApps.includes(panel.id)) {
    reset(g)
    return
  }

  const progress = interrupted ? (g.previewAnimation?.effect.getComputedTiming().progress ?? 0) : 1
  const x = panel.x * (1 - progress)
  const corner = panel.corner * (1 - progress)
  reset(g)
  panel.x = x
  panel.corner = corner
  handoff.value = panel
  system.resumeApp(panel.id)
  lastRecent = system.recentApps

  // Keep this exact panel mounted until it can hand off to the live application.
  const deadline = performance.now() + 800
  const revealApp = () => {
    if (handoff.value !== panel) return
    const app = screenRef.el?.querySelector('.app-window[data-phase="open"][data-content-ready="true"]')
    const ready = app?.dataset.appId === panel.id || performance.now() >= deadline
    if (!gesture && ready) handoff.value = null
    else requestAnimationFrame(revealApp)
  }
  requestAnimationFrame(revealApp)
}

watch([eligible, () => system.activeAppId, () => system.recentApps], ([allowed, appId, recent]) => {
  if (!allowed || (gesture && appId !== gesture.appId)) reset()
  if (!allowed || (handoff.value && handoff.value.id !== appId)) handoff.value = null
  if (recent !== lastRecent) {
    switchOrder = [...recent]
    lastRecent = recent
    reset()
  }
})
watch(canDwell, (allowed) => { if (!allowed) clearDwell() })
onBeforeUnmount(() => {
  reset()
  handoff.value = null
})

defineExpose({ canStart, begin, move, release })
</script>

<template>
  <div
    v-for="panel in panels"
    :key="panel.id"
    :ref="(el) => { panel.el = el }"
    class="quick-switch-card"
    :data-app-id="panel.id"
    :style="{ translate: px(panel.x), clipPath: roundedClip(panel.corner), background: panel.app?.gradient }"
    inert
    aria-hidden="true"
  >
    <component :is="resolveAppComponent(panel.id)" :app="panel.app" />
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
