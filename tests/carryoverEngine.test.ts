import { describe, expect, it } from 'vitest'
import { applyCarryover, CARRYOVER_RULES } from '../src/engines/carryoverEngine'

describe('结转引擎（R28：每日上限 20 分钟，超出滚到次日）', () => {
  it('原始 11 分钟（无结转）：计入 11，结转 0，获星', () => {
    expect(
      applyCarryover({ rawTotalMinutes: 11, carryoverFromPrev: 0, completedCount: 1 }),
    ).toEqual({
      rawTotalMinutes: 11,
      carryoverFromPrev: 0,
      cappedTotalMinutes: 11,
      carryoverToNext: 0,
      starEarned: 1,
    })
  })

  it('原始 20 分钟（无结转）：计入 20，结转 0，获星', () => {
    const r = applyCarryover({ rawTotalMinutes: 20, carryoverFromPrev: 0, completedCount: 1 })
    expect(r.cappedTotalMinutes).toBe(20)
    expect(r.carryoverToNext).toBe(0)
    expect(r.starEarned).toBe(1)
  })

  it('原始 25 分钟（无结转）：计入 20，结转 5', () => {
    const r = applyCarryover({ rawTotalMinutes: 25, carryoverFromPrev: 0, completedCount: 2 })
    expect(r.cappedTotalMinutes).toBe(20)
    expect(r.carryoverToNext).toBe(5)
    expect(r.starEarned).toBe(1)
  })

  it('原始 18 + 昨日结转 3：合计 21 → 计入 20，结转 1', () => {
    const r = applyCarryover({ rawTotalMinutes: 18, carryoverFromPrev: 3, completedCount: 1 })
    expect(r.cappedTotalMinutes).toBe(20)
    expect(r.carryoverToNext).toBe(1)
  })

  it('原始 15 + 昨日结转 3：合计 18 < 20 → 计入 18，结转 0', () => {
    const r = applyCarryover({ rawTotalMinutes: 15, carryoverFromPrev: 3, completedCount: 1 })
    expect(r.cappedTotalMinutes).toBe(18)
    expect(r.carryoverToNext).toBe(0)
  })

  it('原始 0 分钟（无任务）：计入 0，结转 0，不获星', () => {
    const r = applyCarryover({ rawTotalMinutes: 0, carryoverFromPrev: 0, completedCount: 0 })
    expect(r.cappedTotalMinutes).toBe(0)
    expect(r.carryoverToNext).toBe(0)
    expect(r.starEarned).toBe(0)
  })

  it('原始 0 + 昨日结转 3：仅结转 3 分钟计入，不够获星', () => {
    const r = applyCarryover({ rawTotalMinutes: 0, carryoverFromPrev: 3, completedCount: 0 })
    expect(r.cappedTotalMinutes).toBe(3)
    expect(r.carryoverToNext).toBe(0)
    expect(r.starEarned).toBe(0)
  })

  it('原始 0 + 昨日结转 15：计入 15，但零任务不获星（R28 收口）', () => {
    const r = applyCarryover({ rawTotalMinutes: 0, carryoverFromPrev: 15, completedCount: 0 })
    expect(r.cappedTotalMinutes).toBe(15)
    expect(r.starEarned).toBe(0)
  })

  it('原始 2 + 昨日结转 15 + 完成 1 项：计入 17，获星', () => {
    const r = applyCarryover({ rawTotalMinutes: 2, carryoverFromPrev: 15, completedCount: 1 })
    expect(r.cappedTotalMinutes).toBe(17)
    expect(r.starEarned).toBe(1)
  })

  it('负数输入视为 0（防御性）', () => {
    const r = applyCarryover({
      rawTotalMinutes: -5,
      carryoverFromPrev: -2,
      completedCount: 0,
    })
    expect(r.cappedTotalMinutes).toBe(0)
    expect(r.carryoverToNext).toBe(0)
  })

  it('连续多天结转：D1 25 → D2 raw 10 + carry 5 = 15，D2 不结转', () => {
    const d1 = applyCarryover({ rawTotalMinutes: 25, carryoverFromPrev: 0, completedCount: 1 })
    expect(d1.carryoverToNext).toBe(5)
    const d2 = applyCarryover({
      rawTotalMinutes: 10,
      carryoverFromPrev: d1.carryoverToNext,
      completedCount: 1,
    })
    expect(d2.cappedTotalMinutes).toBe(15)
    expect(d2.carryoverToNext).toBe(0)
  })

  it('连续多天多次超限：D1 30(+10) → D2 raw 30+10=40(+20) → D3 继续滚', () => {
    const d1 = applyCarryover({ rawTotalMinutes: 30, carryoverFromPrev: 0, completedCount: 1 })
    expect(d1.carryoverToNext).toBe(10)
    const d2 = applyCarryover({
      rawTotalMinutes: 30,
      carryoverFromPrev: 10,
      completedCount: 1,
    })
    expect(d2.carryoverToNext).toBe(20)
    const d3 = applyCarryover({
      rawTotalMinutes: 30,
      carryoverFromPrev: 20,
      completedCount: 1,
    })
    expect(d3.cappedTotalMinutes).toBe(20)
    expect(d3.carryoverToNext).toBe(30) // 30+20-20=30
  })

  it('恰好 20 分钟封顶不结转：边界测试', () => {
    const r = applyCarryover({ rawTotalMinutes: 19, carryoverFromPrev: 1, completedCount: 1 })
    expect(r.cappedTotalMinutes).toBe(20)
    expect(r.carryoverToNext).toBe(0)
  })

  it('封顶值是项目常量', () => {
    expect(CARRYOVER_RULES.dailyMinutesCap).toBe(20)
  })
})
