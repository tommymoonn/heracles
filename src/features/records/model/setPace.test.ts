import { describe, expect, it } from 'vitest'

import { describeSetPace } from './setPace'

const seconds = (...values: number[]) => values.map((value) => value * 1_000)

describe('describeSetPace', () => {
  it('has nothing to say without a gap', () => {
    expect(describeSetPace([])).toBeNull()
    expect(describeSetPace(seconds(30))).toBeNull()
  })

  it('names the usual gap and the set that waited longest', () => {
    expect(describeSetPace(seconds(30, 150, 270, 458, 580))).toBe(
      'Usually 2:02 from one set to the next. Longest gap 3:08, before set 4.',
    )
  })

  it('leaves out a longest gap that is about the usual one', () => {
    expect(describeSetPace(seconds(30, 150, 270, 395))).toBe(
      'Usually 2:00 from one set to the next.',
    )
  })

  it('says nothing about sets tapped seconds apart', () => {
    expect(describeSetPace(seconds(2, 3, 3, 4, 5))).toBeNull()
    expect(describeSetPace(seconds(2, 5))).toBeNull()
  })

  it('does not call a single gap usual', () => {
    expect(describeSetPace(seconds(30, 120))).toBe('1:30 between the two sets.')
  })
})
