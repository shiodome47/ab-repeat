import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { NO_REST, REST_IDLE, RestCurtain, RestCycleControl, clampRestCycle, createRestController, restRemaining, restSeconds } from '../index'
import type { ABRange, RestCycle, RestState } from '../index'

/** 時計とタイマーを手で進める */
function setup(cycle: RestCycle, range: ABRange = { a: 10, b: 13 }, rate = 1) {
  let t = 1000
  let timer: { fn: () => void; at: number } | null = null
  const pause = vi.fn()
  const resume = vi.fn()
  const states: RestState[] = []
  const live = { cycle, range, rate }
  const rest = createRestController({
    getCycle: () => live.cycle,
    getRange: () => live.range,
    getRate: () => live.rate,
    pause,
    resume: () => {
      resume()
      // 本物のプレイヤーは、再生を始めると「再生した」と知らせてくる
      rest.onPlay()
    },
    onChange: (s) => states.push(s),
    now: () => t,
    setTimer: (fn, ms) => (timer = { fn, at: t + ms }),
    clearTimer: () => (timer = null),
  })
  const advance = (ms: number) => {
    t += ms
    if (timer && t >= timer.at) {
      const { fn } = timer
      timer = null
      fn()
    }
  }
  return { rest, pause, resume, states, advance, live, now: () => t, hasTimer: () => timer !== null }
}

describe('休みの長さ（restSeconds）・決まりの範囲（clampRestCycle）', () => {
  it('区間の長さ × 休みの回数 ÷ 再生の速さ', () => {
    expect(restSeconds({ a: 10, b: 13 }, { plays: 5, rests: 2 })).toBe(6)
    expect(restSeconds({ a: 10, b: 13 }, { plays: 5, rests: 2 }, 0.5)).toBe(12)
    expect(restSeconds({ a: 10, b: 13 }, { plays: 5, rests: 0 })).toBe(0)
    expect(restSeconds({ a: 10, b: null }, { plays: 5, rests: 2 })).toBe(0)
    expect(restSeconds({ a: 10, b: 13 }, { plays: 5, rests: 2 }, 0)).toBe(6)
  })

  it('範囲の外・数でない値は、使える値にそろえる', () => {
    expect(clampRestCycle({ plays: 99, rests: -3 })).toEqual({ plays: 10, rests: 0 })
    expect(clampRestCycle({ plays: 2.6, rests: 1.2 })).toEqual({ plays: 3, rests: 1 })
    expect(clampRestCycle({ plays: Number.NaN })).toEqual(NO_REST)
    expect(clampRestCycle(null)).toEqual(NO_REST)
  })
})

describe('休みを入れたくり返し（createRestController）', () => {
  it('5 回くり返したら止めて、2 回ぶん待ってから始める。それをくり返す', () => {
    const { rest, pause, resume, advance, now } = setup({ plays: 5, rests: 2 })
    for (let i = 0; i < 4; i++) expect(rest.onLoop()).toBe(false)
    expect(pause).not.toHaveBeenCalled()
    expect(rest.getState().playsDone).toBe(4)

    expect(rest.onLoop()).toBe(true)
    expect(pause).toHaveBeenCalledTimes(1)
    expect(rest.getState()).toMatchObject({ resting: true, totalMs: 6000, endsAt: now() + 6000 })
    expect(restRemaining(rest.getState(), now())).toBe(6)

    advance(5900)
    expect(resume).not.toHaveBeenCalled()
    expect(restRemaining(rest.getState(), now())).toBe(1)
    advance(100)
    expect(resume).toHaveBeenCalledTimes(1)
    expect(rest.getState()).toEqual(REST_IDLE)

    // 次の回りも同じ
    for (let i = 0; i < 4; i++) rest.onLoop()
    expect(rest.onLoop()).toBe(true)
    expect(pause).toHaveBeenCalledTimes(2)
  })

  it('休みが 0 なら、ふつうの A-B リピート（止めない）', () => {
    const { rest, pause } = setup({ plays: 1, rests: 0 })
    for (let i = 0; i < 20; i++) expect(rest.onLoop()).toBe(false)
    expect(pause).not.toHaveBeenCalled()
    expect(rest.getState()).toEqual(REST_IDLE)
  })

  it('再生の速さが遅いときは、休みも長くなる', () => {
    const { rest, resume, advance } = setup({ plays: 1, rests: 1 }, { a: 0, b: 4 }, 0.5)
    expect(rest.onLoop()).toBe(true)
    advance(7999)
    expect(resume).not.toHaveBeenCalled()
    advance(1)
    expect(resume).toHaveBeenCalledTimes(1)
  })

  it('「すぐ再生」（skip）: 休みを切り上げて始める。タイマーは残さない', () => {
    const { rest, resume, advance, hasTimer } = setup({ plays: 1, rests: 3 })
    rest.onLoop()
    rest.skip()
    expect(resume).toHaveBeenCalledTimes(1)
    expect(rest.getState()).toEqual(REST_IDLE)
    expect(hasTimer()).toBe(false)
    advance(60000)
    expect(resume).toHaveBeenCalledTimes(1)
    // 休んでいないときは何もしない
    rest.skip()
    expect(resume).toHaveBeenCalledTimes(1)
  })

  it('休みの途中で利用者が再生したら、休みをやめる（もう一度は始めない）', () => {
    const { rest, resume, advance } = setup({ plays: 1, rests: 3 })
    rest.onLoop()
    rest.onPlay()
    expect(rest.getState()).toEqual(REST_IDLE)
    advance(60000)
    expect(resume).not.toHaveBeenCalled()
  })

  it('やめる（cancel）: A・B を外したとき。動画は始めず、数えた回数も戻す', () => {
    const { rest, resume, advance } = setup({ plays: 3, rests: 1 })
    rest.onLoop()
    rest.onLoop()
    rest.cancel()
    expect(rest.getState().playsDone).toBe(0)
    rest.onLoop()
    rest.onLoop()
    expect(rest.onLoop()).toBe(true)
    rest.cancel()
    advance(60000)
    expect(resume).not.toHaveBeenCalled()
  })

  it('途中で決まりを変えたら、次のくり返しから新しい決まりで数える', () => {
    const { rest, live, pause } = setup({ plays: 5, rests: 2 })
    rest.onLoop()
    rest.onLoop()
    live.cycle = { plays: 3, rests: 1 }
    expect(rest.onLoop()).toBe(true)
    expect(pause).toHaveBeenCalledTimes(1)
    expect(rest.getState().totalMs).toBe(3000)
  })

  it('状態が変わるたびに知らせる', () => {
    const { rest, states, advance } = setup({ plays: 2, rests: 1 })
    rest.onLoop()
    rest.onLoop()
    advance(3000)
    expect(states.map((s) => [s.resting, s.playsDone])).toEqual([[false, 1], [true, 2], [false, 0]])
  })
})

describe('画面（RestCycleControl・RestCurtain）', () => {
  it('回数と休みを選ぶと、新しい決まりを知らせる', () => {
    const onChange = vi.fn()
    render(<RestCycleControl value={{ plays: 5, rests: 2 }} onChange={onChange} />)
    expect(screen.getByLabelText('くり返す回数')).toHaveValue('5')
    expect(screen.getByLabelText('休みの長さ')).toHaveValue('2')
    fireEvent.change(screen.getByLabelText('くり返す回数'), { target: { value: '3' } })
    expect(onChange).toHaveBeenLastCalledWith({ plays: 3, rests: 2 })
    fireEvent.change(screen.getByLabelText('休みの長さ'), { target: { value: '0' } })
    expect(onChange).toHaveBeenLastCalledWith({ plays: 5, rests: 0 })
    expect(screen.getByRole('option', { name: '休みなし' })).toBeInTheDocument()
  })

  it('幕は、休んでいるあいだだけ出る。押すと「すぐ再生」', () => {
    const onSkip = vi.fn()
    const { rerender } = render(<RestCurtain state={REST_IDLE} onSkip={onSkip} />)
    expect(screen.queryByTestId('ab-rest-curtain')).toBeNull()
    rerender(<RestCurtain state={{ resting: true, endsAt: Date.now() + 5500, totalMs: 6000, playsDone: 5 }} onSkip={onSkip} />)
    expect(screen.getByRole('timer')).toHaveTextContent('あと 6 秒')
    fireEvent.click(screen.getByTestId('ab-rest-curtain'))
    expect(onSkip).toHaveBeenCalledTimes(1)
  })
})
