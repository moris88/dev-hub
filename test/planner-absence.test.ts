import { describe, expect, it } from 'vitest'
import { isAbsence } from '../src/shared/planner/scheduler'

describe('isAbsence', () => {
  it('ferie, permessi e festivi sono assenze, il resto no', () => {
    expect(isAbsence('VACATION')).toBe(true)
    expect(isAbsence('LEAVE')).toBe(true)
    expect(isAbsence('HOLIDAY')).toBe(true)
    expect(isAbsence('MEETING')).toBe(false)
    expect(isAbsence('PROJECT_P1')).toBe(false)
  })
})
