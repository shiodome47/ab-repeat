import { MAX_PLAYS, MAX_RESTS, clampRestCycle, useRestCountdown } from './rest'
import type { RestCycle, RestState } from './rest'

/** 休みを入れたくり返しの文言。変えたいものだけ labels で渡す */
export interface RestLabels {
  /** 回数の欄の読み上げ・ヒント */
  plays: string
  rests: string
  /** 回数の選択肢（「5回」） */
  playsOption: (n: number) => string
  /** 休みの選択肢（「2回ぶん休む」。0 は「休みなし」） */
  restsOption: (n: number) => string
  /** 休みのあいだ、幕に出す文 */
  resting: string
  /** 残りの秒 */
  remaining: (seconds: number) => string
  /** 休みを切り上げるボタン */
  skip: string
}

export const JA_REST_LABELS: RestLabels = {
  plays: 'くり返す回数',
  rests: '休みの長さ',
  playsOption: (n) => `${n}回`,
  restsOption: (n) => (n === 0 ? '休みなし' : `${n}回ぶん休む`),
  resting: '思い出して、やってみましょう',
  remaining: (s) => `あと ${s} 秒`,
  skip: 'すぐ再生',
}

export const EN_REST_LABELS: RestLabels = {
  plays: 'Plays before a pause',
  rests: 'Pause length',
  playsOption: (n) => `${n}×`,
  restsOption: (n) => (n === 0 ? 'No pause' : `pause ${n}×`),
  resting: 'Recall it and try it yourself',
  remaining: (s) => `${s}s left`,
  skip: 'Play now',
}

export interface RestCycleControlProps {
  value: RestCycle
  onChange: (next: RestCycle) => void
  labels?: Partial<RestLabels>
  className?: string
}

/**
 * 「◯回くり返したら、◯回ぶん休む」を決める欄。<ABRepeatControls> の extra に入れる
 * （見た目は style.css。.ab-repeat の中に置けば、色がそろう）
 */
export function RestCycleControl({ value, onChange, labels: labelsProp, className }: RestCycleControlProps) {
  const labels = { ...JA_REST_LABELS, ...labelsProp }
  const cycle = clampRestCycle(value)
  return (
    <span className={['ab-repeat__rest', className].filter(Boolean).join(' ')} data-active={cycle.rests > 0 ? 'true' : 'false'}>
      <select
        className="ab-repeat__select"
        aria-label={labels.plays}
        title={labels.plays}
        value={cycle.plays}
        onChange={(e) => onChange({ ...cycle, plays: Number(e.target.value) })}
      >
        {Array.from({ length: MAX_PLAYS }, (_, i) => i + 1).map((n) => (
          <option key={n} value={n}>
            {labels.playsOption(n)}
          </option>
        ))}
      </select>
      <span className="ab-repeat__arrow" aria-hidden="true">
        →
      </span>
      <select
        className="ab-repeat__select"
        aria-label={labels.rests}
        title={labels.rests}
        value={cycle.rests}
        onChange={(e) => onChange({ ...cycle, rests: Number(e.target.value) })}
      >
        {Array.from({ length: MAX_RESTS + 1 }, (_, i) => i).map((n) => (
          <option key={n} value={n}>
            {labels.restsOption(n)}
          </option>
        ))}
      </select>
    </span>
  )
}

export interface RestCurtainProps {
  state: RestState
  /** 「すぐ再生」（RestController の skip） */
  onSkip: () => void
  labels?: Partial<RestLabels>
  className?: string
}

/**
 * 休みのあいだ、動画を隠す幕。動画を包む要素（position: relative）の中に置く。
 * 休んでいないときは何も出さない。幕のどこを押しても「すぐ再生」
 */
export function RestCurtain({ state, onSkip, labels: labelsProp, className }: RestCurtainProps) {
  const labels = { ...JA_REST_LABELS, ...labelsProp }
  const seconds = useRestCountdown(state)
  if (!state.resting) return null
  const done = state.totalMs > 0 && state.endsAt !== null ? 1 - Math.max(0, state.endsAt - Date.now()) / state.totalMs : 0
  return (
    <button type="button" className={['ab-rest-curtain', className].filter(Boolean).join(' ')} onClick={onSkip} data-testid="ab-rest-curtain">
      <span className="ab-rest-curtain__text">{labels.resting}</span>
      <span className="ab-rest-curtain__time" role="timer" aria-live="off">
        {labels.remaining(seconds)}
      </span>
      <span className="ab-rest-curtain__bar" aria-hidden="true">
        <span style={{ width: `${Math.min(100, Math.max(0, done * 100))}%` }} />
      </span>
      <span className="ab-rest-curtain__skip">{labels.skip}</span>
    </button>
  )
}
