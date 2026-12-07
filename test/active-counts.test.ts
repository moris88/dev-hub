import { describe, expect, it } from 'vitest'
import { countActive } from '../src/shared/active-counts'
import type { Alarm } from '../src/shared/alarms'
import type { CountdownTimer } from '../src/shared/timers'

const alarm = (enabled: boolean): Alarm => ({ id: String(Math.random()), enabled }) as unknown as Alarm
const timer = (state: CountdownTimer['state']): CountdownTimer =>
  ({ id: String(Math.random()), state }) as unknown as CountdownTimer

describe('countActive', () => {
  it('conta solo le sveglie accese e i timer in corso', () => {
    expect(
      countActive(
        [alarm(true), alarm(false), alarm(true)],
        [timer('running'), timer('paused'), timer('finished'), timer('running')],
      ),
    ).toEqual({ alarms: 2, timers: 2 })
  })

  it('a zero quando non c è nulla', () => {
    expect(countActive([], [])).toEqual({ alarms: 0, timers: 0 })
  })
})
