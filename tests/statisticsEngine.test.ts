import { describe, expect, it } from 'vitest'
import {
  calcStreak,
  computeCategoryStats,
  computePeriodStats,
  type StatDayInput,
} from '../src/engines/statisticsEngine'

function day(overrides: Partial<StatDayInput> & { date: string }): StatDayInput {
  return {
    status: 'normal',
    plannedCount: 5,
    completedCount: 3,
    taskMinutes: 6,
    bonusMinutes: 5,
    totalMinutes: 11,
    starEarned: 1,
    ...overrides,
  }
}

describe('统计引擎（PRD 10.5 / R4）', () => {
  it('特殊状态日不计入完成率分母，但星星与分钟仍统计（R4/R11）', () => {
    const stats = computePeriodStats([
      day({ date: '2026-11-01', plannedCount: 5, completedCount: 5 }),
      day({ date: '2026-11-02', plannedCount: 5, completedCount: 0, starEarned: 0, totalMinutes: 0, taskMinutes: 0, bonusMinutes: 0 }),
      day({ date: '2026-11-03', status: 'sick', plannedCount: 4, completedCount: 4 }),
    ])
    // 完成率:正常学习日 5/10 = 50%
    expect(stats.rate).toBe(50)
    // 特殊日不计入分母,但计划/完成/星星/分钟为全部有效日
    expect(stats.normalDays).toBe(2)
    expect(stats.specialDays).toBe(1)
    expect(stats.plannedCount).toBe(14)
    expect(stats.completedCount).toBe(9)
    // 星星:正常日 1 + 0 + 特殊日 1 = 2(特殊日获星计入,R11)
    expect(stats.stars).toBe(2)
  })

  it('无任务日期不计入完成率分母', () => {
    const stats = computePeriodStats([
      day({ date: '2026-11-01', plannedCount: 0, completedCount: 0, starEarned: 0, totalMinutes: 0, taskMinutes: 0, bonusMinutes: 0 }),
      day({ date: '2026-11-02', plannedCount: 5, completedCount: 5 }),
    ])
    expect(stats.rate).toBe(100)
    expect(stats.normalDays).toBe(1)
  })

  it('完成率四舍五入', () => {
    const stats = computePeriodStats([day({ date: '2026-11-01', plannedCount: 3, completedCount: 1, starEarned: 0 })])
    expect(stats.rate).toBe(33)
  })

  it('空数据全为 0', () => {
    const stats = computePeriodStats([])
    expect(stats).toEqual({
      normalDays: 0,
      specialDays: 0,
      plannedCount: 0,
      completedCount: 0,
      taskMinutes: 0,
      bonusMinutes: 0,
      totalMinutes: 0,
      stars: 0,
      rate: 0,
      streak: 0,
    })
  })
})

describe('连续正常学习日（PRD 10.4）', () => {
  it('特殊状态日不中断连续记录', () => {
    const streak = calcStreak([
      day({ date: '2026-11-01' }),
      day({ date: '2026-11-02', status: 'sick' }),
      day({ date: '2026-11-03' }),
    ])
    expect(streak).toBe(2)
  })

  it('无任务日中断连续记录', () => {
    const streak = calcStreak([
      day({ date: '2026-11-01' }),
      day({ date: '2026-11-02', plannedCount: 0 }),
      day({ date: '2026-11-03' }),
    ])
    expect(streak).toBe(1)
  })

  it('末尾为特殊日时向前跳过', () => {
    const streak = calcStreak([
      day({ date: '2026-11-01' }),
      day({ date: '2026-11-02' }),
      day({ date: '2026-11-03', status: 'rest' }),
    ])
    expect(streak).toBe(2)
  })
})

describe('任务分类统计', () => {
  it('按分类聚合并按计划数降序', () => {
    const stats = computeCategoryStats([
      { category: '生活', completed: true },
      { category: '学习', completed: false },
      { category: '生活', completed: false },
    ])
    expect(stats).toEqual([
      { category: '生活', planned: 2, completed: 1 },
      { category: '学习', planned: 1, completed: 0 },
    ])
  })
})
