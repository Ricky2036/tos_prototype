import { useControlStore } from '../stores/controlStore'
import { usePrivacyStore } from '../stores/privacyStore'
import { useShareStore } from '../stores/shareStore'
import { useSystemStore } from '../stores/systemStore'

/**
 * 底部导航栏（手势条下滑 / 三键 Home 键左右滑）触发单手模式的共用判据与坐标换算。
 */
export function useNavOneHanded() {
  const system = useSystemStore()
  const control = useControlStore()
  const shareStore = useShareStore()
  const privacy = usePrivacyStore()

  function canStart() {
    return (
      system.screenOn &&
      control.oneHandedGestureEnabled &&
      control.oneHandedGestureMode !== 'top' &&
      !control.oneHanded &&
      !control.oneHandedEditing &&
      system.baseLayer !== 'lock' &&
      !system.anyOverlayOpen() &&
      !shareStore.isOpen &&
      !privacy.settingsPage &&
      !system.appSwitcherOpen &&
      !control.powerMenuOpen &&
      !control.volumePanelOpen &&
      !control.flashlightPanelOpen &&
      control.sideVolumeMode === 'hidden'
    )
  }

  function measureStageScale(el) {
    const stage = el?.closest?.('.screen-stage')
    const stageRect = stage?.getBoundingClientRect()
    const logicalW = stage?.offsetWidth || 360
    return stageRect && stageRect.width > 0 ? stageRect.width / logicalW : 1
  }

  function settleGesture(side, progress, velocityTracker, span, cancelled) {
    const vProgress = (velocityTracker.velocity() * 1000) / span
    const shouldActivate =
      !cancelled &&
      canStart() &&
      (progress >= 0.3 || (progress >= 0.16 && vProgress > 0.45))
    if (shouldActivate) {
      control.activateOneHanded(side)
    } else {
      control.clearOneHandedGesturePreview()
    }
    return shouldActivate
  }

  return {
    canStart,
    measureStageScale,
    settleGesture
  }
}
