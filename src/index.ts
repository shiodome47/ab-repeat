// A-B リピート（区間を決めて、くり返し再生する）の部品。
// 見た目は '@shiodome47/ab-repeat/style.css' を 1 回だけ読み込む。

export {
  AB_STEP,
  EMPTY_RANGE,
  MIN_GAP,
  PLAYED_THROUGH_WINDOW,
  adjustA,
  adjustB,
  formatTime,
  isLooping,
  isPlayedThrough,
  setA,
  setRange,
  toggleA,
  toggleB,
} from './core'
export type { ABRange } from './core'

export { attachVideoABLoop, useVideoABLoop } from './videoLoop'
export type { LoopableVideo, VideoABLoop, VideoABLoopOptions } from './videoLoop'

export { createPolledABLoop } from './polledLoop'
export type { PolledABLoop, PolledABLoopOptions } from './polledLoop'

export { ABRepeatControls } from './ABRepeatControls'
export type { ABRepeatControlsProps, ABRepeatTheme } from './ABRepeatControls'

export { EN_LABELS, JA_LABELS } from './labels'
export type { ABRepeatLabels } from './labels'

// 休みを入れたくり返し（リプロダクションの練習。0.3.0 から）
export { MAX_PLAYS, MAX_RESTS, NO_REST, REST_IDLE, clampRestCycle, createRestController, restRemaining, restSeconds, useRestCountdown } from './rest'
export type { RestController, RestControllerOptions, RestCycle, RestState } from './rest'

export { EN_REST_LABELS, JA_REST_LABELS, RestCurtain, RestCycleControl } from './RestControls'
export type { RestCurtainProps, RestCycleControlProps, RestLabels } from './RestControls'
