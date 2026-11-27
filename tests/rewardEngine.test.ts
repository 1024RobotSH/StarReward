import { describe, expect, it } from 'vitest'
import { calculateDailyReward, REWARD_RULES } from '../src/engines/rewardEngine'

/** 构造 n 项任务，前 completed 项标记完成（额外奖励依次取 extraMinutes） */
function makeTasks(
  count: number,
  extraMinutes: number[],
  completedCount: number,
): { completed: boolean; extraMinutes: number }[] {
  return Array.from({ length: count }, (_, i) => ({
    completed: i < completedCount,
    extraMinutes: extraMinutes[i] ?? 0,
  }))
}

describe('奖励计算引擎（PRD 6.5 验收矩阵 + R19 三分类奖励）', () => {
  it('完成 0 项任务：0 分钟，0 颗星', () => {
    const r = calculateDailyReward([])
    expect(r).toEqual({
      completedCount: 0,
      taskMinutes: 0,
      baseBonusMinutes: 0,
      dayBonusMinutes: 0,
      bonusMinutes: 0,
      totalMinutes: 0,
      starEarned: 0,
    })
  })

  it('完成 1 项任务（基础 2 分钟）：2 分钟，0 颗星', () => {
    const r = calculateDailyReward(makeTasks(1, [0], 1))
    expect(r).toEqual({
      completedCount: 1,
      taskMinutes: 2,
      baseBonusMinutes: 0,
      dayBonusMinutes: 0,
      bonusMinutes: 0,
      totalMinutes: 2,
      starEarned: 0,
    })
  })

  it('完成 2 项任务：任务 4 + 基础 5 = 9 分钟，0 颗星', () => {
    const r = calculateDailyReward(makeTasks(2, [0, 0], 2))
    expect(r.taskMinutes).toBe(4)
    expect(r.baseBonusMinutes).toBe(5)
    expect(r.totalMinutes).toBe(9)
    expect(r.starEarned).toBe(0)
  })

  it('完成 3 项任务：任务 6 + 基础 5 = 11 分钟，1 颗星', () => {
    const r = calculateDailyReward(makeTasks(3, [0, 0, 0], 3))
    expect(r.taskMinutes).toBe(6)
    expect(r.baseBonusMinutes).toBe(5)
    expect(r.totalMinutes).toBe(11)
    expect(r.starEarned).toBe(1)
  })

  it('总奖励正好 10 分钟：不获星（严格大于才获星）', () => {
    // 2 项任务，额外奖励 +0 与 +1：(2+0)+(2+1)+5 = 10
    const r = calculateDailyReward(makeTasks(2, [0, 1], 2))
    expect(r.totalMinutes).toBe(10)
    expect(r.starEarned).toBe(0)
  })

  it('总奖励超过 10 分钟（11 分钟）：获星', () => {
    const r = calculateDailyReward(makeTasks(3, [0, 0, 0], 3))
    expect(r.totalMinutes).toBe(11)
    expect(r.starEarned).toBe(1)
  })

  it.each([0, 1, 2, 3] as const)('单任务额外奖励 +%i 分钟计入任务时长', (extra) => {
    const r = calculateDailyReward([{ completed: true, extraMinutes: extra }])
    expect(r.taskMinutes).toBe(REWARD_RULES.baseTaskMinutes + extra)
  })

  it('临时任务参与计算：1 固定 + 1 临时 = 2 项，触发基础奖励', () => {
    const tasks = [
      { completed: true, extraMinutes: 0 }, // 固定任务
      { completed: true, extraMinutes: 0 }, // 临时任务
    ]
    const r = calculateDailyReward(tasks)
    expect(r.completedCount).toBe(2)
    expect(r.baseBonusMinutes).toBe(5)
  })

  it('任务撤销：3 项完成获星后撤销 1 项，取消获星资格', () => {
    const before = calculateDailyReward(makeTasks(3, [0, 0, 0], 3))
    expect(before.starEarned).toBe(1)

    const after = calculateDailyReward(makeTasks(3, [0, 0, 0], 2))
    expect(after.totalMinutes).toBe(9)
    expect(after.starEarned).toBe(0)
  })

  it('多次重复计算：相同输入得到相同结果（确定性）', () => {
    const tasks = makeTasks(4, [0, 1, 0, 2], 4)
    const first = calculateDailyReward(tasks)
    const second = calculateDailyReward(tasks)
    expect(second).toEqual(first)
  })

  it('完成奖励与模板解耦：只使用任务上的实际额外奖励', () => {
    const tasks = makeTasks(3, [2, 2, 2], 3)
    const r = calculateDailyReward(tasks)
    expect(r.taskMinutes).toBe(12) // 3 × (2 + 2)
    expect(r.totalMinutes).toBe(17)
  })
})

describe('当天奖励（R17/R19：0-5 分钟，默认 0）', () => {
  it('未完成任务时当天奖励不计入', () => {
    const r = calculateDailyReward([], { dayBonusMinutes: 5 })
    expect(r.totalMinutes).toBe(0)
    expect(r.dayBonusMinutes).toBe(0)
    expect(r.starEarned).toBe(0)
  })

  it('至少完成 1 项任务时计入', () => {
    const r = calculateDailyReward(makeTasks(1, [0], 1), { dayBonusMinutes: 5 })
    expect(r.dayBonusMinutes).toBe(5)
    expect(r.taskMinutes).toBe(2)
    expect(r.totalMinutes).toBe(7)
  })

  it('三分类叠加获星：3 项任务 + 当天奖励 5 = 16 分钟 → 获星', () => {
    const r = calculateDailyReward(makeTasks(3, [0, 0, 0], 3), { dayBonusMinutes: 5 })
    expect(r.taskMinutes).toBe(6)
    expect(r.baseBonusMinutes).toBe(5)
    expect(r.dayBonusMinutes).toBe(5)
    expect(r.totalMinutes).toBe(16)
    expect(r.starEarned).toBe(1)
  })

  it('总奖励恰好 10 分钟仍不获星（1 项 +3 额外 + 当天 5）', () => {
    const r = calculateDailyReward(makeTasks(1, [3], 1), { dayBonusMinutes: 5 })
    expect(r.totalMinutes).toBe(10)
    expect(r.starEarned).toBe(0)
  })

  it('负值当天奖励按 0 处理', () => {
    const r = calculateDailyReward(makeTasks(1, [0], 1), { dayBonusMinutes: -5 })
    expect(r.dayBonusMinutes).toBe(0)
    expect(r.totalMinutes).toBe(2)
  })
})
