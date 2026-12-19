import { useEffect, useState } from 'react'
import { isLooping } from './core'
import type { ABRange } from './core'

/**
 * 休みを入れたくり返し（リプロダクションの練習）。
 *
 * 区間を plays 回くり返したら、区間の長さ × rests 回ぶんのあいだ止めて、また A から始める。
 * 止まっているあいだに、手本を思い出して自分でやってみる。
 *
 * この部品は、数える・待つ・知らせる、だけをする。動画を止める・始める・隠すのは使う側
 * （pause・resume を渡す。隠すのは <RestCurtain> か、state.resting を見て自分で）。
 */
export interface RestCycle {
  /** 何回くり返したら休むか（1〜MAX_PLAYS） */
  plays: number
  /** 区間の何回ぶん休むか（0〜MAX_RESTS。0 は休まない = ふつうの A-B リピート） */
  rests: number
}

export const MAX_PLAYS = 10
export const MAX_RESTS = 5
/** 休まない（ふつうの A-B リピート） */
export const NO_REST: RestCycle = { plays: 1, rests: 0 }

const whole = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback

/** 保存してあった値などを、使える範囲の整数にそろえる */
export function clampRestCycle(cycle: Partial<RestCycle> | null | undefined): RestCycle {
  return { plays: whole(cycle?.plays, 1, MAX_PLAYS, NO_REST.plays), rests: whole(cycle?.rests, 0, MAX_RESTS, NO_REST.rests) }
}

/**
 * 休みの長さ（秒）。区間の長さ × rests ÷ 再生の速さ
 * （0.5 倍で見ているなら、手本も 2 倍かかるので、休みも 2 倍にする）。A・B がそろっていなければ 0
 */
export function restSeconds(range: ABRange, cycle: RestCycle, rate = 1): number {
  if (!isLooping(range)) return 0
  const r = rate > 0 && Number.isFinite(rate) ? rate : 1
  return ((range.b - range.a) * clampRestCycle(cycle).rests) / r
}

export interface RestState {
  /** いま休んでいるか */
  resting: boolean
  /** 休みが終わる時刻（ミリ秒。now() と同じ時計）。休んでいなければ null */
  endsAt: number | null
  /** この休みの長さ（ミリ秒） */
  totalMs: number
  /** この回りで、くり返した回数（休みが終わると 0 に戻る） */
  playsDone: number
}

const IDLE: RestState = { resting: false, endsAt: null, totalMs: 0, playsDone: 0 }

export interface RestControllerOptions {
  /** 今の決まり（いつも最新を返す） */
  getCycle: () => RestCycle
  /** 今の A・B */
  getRange: () => ABRange
  /** 今の再生の速さ（1 がふつう）。渡さなければ 1 */
  getRate?: () => number
  /** 動画を止める（休みの始まり） */
  pause: () => void
  /** 動画を始める（休みの終わり。位置は、ループがもう A に戻してある） */
  resume: () => void
  /** 状態が変わったとき（画面に出すため） */
  onChange?: (state: RestState) => void
  /** 今の時刻（ミリ秒）。テスト用 */
  now?: () => number
  /** テスト用（既定は setTimeout・clearTimeout） */
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (id: unknown) => void
}

export interface RestController {
  /** A-B ループの onLoop で呼ぶ（1 回くり返した）。休みに入ったら true */
  onLoop: () => boolean
  /** 動画が再生を始めたときに呼ぶ。休みの途中で利用者が再生したら、休みをやめる（そのまま再生を続ける） */
  onPlay: () => void
  /** 休みを切り上げて、すぐ再生する（「すぐ再生」のボタン）。休んでいなければ何もしない */
  skip: () => void
  /** やめる（A・B を外した・変えた・動画を切り替えた）。動画は始めない。数えた回数も 0 に戻す */
  cancel: () => void
  getState: () => RestState
}

/** 休みを入れたくり返しの進行役。A-B ループ（useVideoABLoop・createPolledABLoop）の onLoop につなぐ */
export function createRestController({
  getCycle,
  getRange,
  getRate = () => 1,
  pause,
  resume,
  onChange,
  now = Date.now,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
}: RestControllerOptions): RestController {
  let state = IDLE
  let timer: unknown = null
  /** こちらが resume() を呼んでいる最中（そのときの onPlay は、利用者の操作ではない） */
  let resuming = false

  const set = (next: RestState) => {
    state = next
    onChange?.(state)
  }
  const stopTimer = () => {
    if (timer !== null) clearTimer(timer)
    timer = null
  }
  const end = (play: boolean) => {
    stopTimer()
    const wasResting = state.resting
    if (state !== IDLE) set(IDLE)
    if (play && wasResting) {
      resuming = true
      try {
        resume()
      } finally {
        resuming = false
      }
    }
  }

  return {
    onLoop: () => {
      if (state.resting) return false
      const cycle = clampRestCycle(getCycle())
      const ms = restSeconds(getRange(), cycle, getRate()) * 1000
      if (cycle.rests === 0 || ms <= 0) {
        if (state !== IDLE) set(IDLE)
        return false
      }
      const playsDone = state.playsDone + 1
      if (playsDone < cycle.plays) {
        set({ ...state, playsDone })
        return false
      }
      pause()
      set({ resting: true, endsAt: now() + ms, totalMs: ms, playsDone })
      stopTimer()
      timer = setTimer(() => {
        timer = null
        end(true)
      }, ms)
      return true
    },
    onPlay: () => {
      if (state.resting && !resuming) end(false)
    },
    skip: () => end(true),
    cancel: () => end(false),
    getState: () => state,
  }
}

/** 休みの残り（秒。切り上げ）。休んでいなければ 0 */
export function restRemaining(state: RestState, now: number): number {
  return state.resting && state.endsAt !== null ? Math.max(0, Math.ceil((state.endsAt - now) / 1000)) : 0
}

/** React で、休みの残りの秒を出す（休んでいるあいだだけ、0.25 秒ごとに描き直す） */
export function useRestCountdown(state: RestState): number {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!state.resting) return
    const id = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(id)
  }, [state.resting, state.endsAt])
  return restRemaining(state, Date.now())
}

/** まだ休んでいない状態（useState の初めの値に） */
export const REST_IDLE: RestState = IDLE
