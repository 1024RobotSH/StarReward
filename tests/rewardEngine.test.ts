import { describe, expect, it } from 'vitest'
import { calculateDailyReward, REWARD_RULES } from '../src/engines/rewardEngine'

/** 构造 n 项任务，前 completed 项标记完成（完成奖励依次取 completedRewardMinutes） */
function makeTasks(
  count: number,
  completedRewardMinutes: number[],
  completedCount: number,
): { completed: boolean; completedRewardMinutes: number }[] {
  return Array.from({ length: count }, (_, i) => ({
    completed: i < completedCount,
    completedRewardMinutes:
      completedRewardMinutes[i] ?? REWARD_RULES.defaultRewardMinutes,
  }))
}

describe('奖励计算引擎（PRD 6.5 验收矩阵 + R18 完成时奖励）', () => {
  it('完成 0 项任务：0 分钟，0 颗星', () => {
    const r = calculateDailyReward([])
    expect(r).toEqual({ completedCount: 0, taskMinutes: 0, bonusMinutes: 0, totalMinutes: 0, starEarned: 0, dayBonusMinutes: 0 })
  })

  it('完成 1 项任务（2 分钟）：2 分钟，0 颗星', () => {
    const r = calculateDailyReward(makeTasks(1, [2], 1))
    expect(r).toEqual({ completedCount: 1, taskMinutes: 2, bonusMinutes: 0, totalMinutes: 2, starEarned: 0, dayBonusMinutes: 0 })
  })

  it('完成 2 项任务（各 2 分钟）：4+5=9 分钟，0 颗星', () => {
    const r = calculateDailyReward(makeTasks(2, [2, 2], 2))
    expect(r).toEqual({ completedCount: 2, taskMinutes: 4, bonusMinutes: 5, totalMinutes: 9, starEarned: 0, dayBonusMinutes: 0 })
  })

  it('完成 3 项任务（各 2 分钟）：6+5=11 分钟，1 颗星', () => {
    const r = calculateDailyReward(makeTasks(3, [2, 2, 2], 3))
    expect(r).toEqual({ completedCount: 3, taskMinutes: 6, bonusMinutes: 5, totalMinutes: 11, starEarned: 1, dayBonusMinutes: 0 })
  })

  it('总奖励正好 10 分钟：不获星（严格大于才获星）', () => {
    // 2 项任务，完成奖励 2 与 3 分钟：2+3+5 = 10
    const r = calculateDailyReward(makeTasks(2, [2, 3], 2))
    expect(r.totalMinutes).toBe(10)
    expect(r.starEarned).toBe(0)
  })

  it('总奖励超过 10 分钟（11 分钟）：获星', () => {
    const r = calculateDailyReward(makeTasks(3, [2, 2, 2], 3))
    expect(r.totalMinutes).toBe(11)
    expect(r.starEarned).toBe(1)
  })

  it('任务奖励 1 分钟：任务奖励为 1 分钟', () => {
    const r = calculateDailyReward([{ completed: true, completedRewardMinutes: 1 }])
    expect(r.taskMinutes).toBe(1)
  })

  it('任务奖励 2 分钟：任务奖励为 2 分钟', () => {
    const r = calculateDailyReward([{ completed: true, completedRewardMinutes: 2 }])
    expect(r.taskMinutes).toBe(2)
  })

  it('任务奖励 3 分钟（单个任务最多 3 分钟）', () => {
    const r = calculateDailyReward([{ completed: true, completedRewardMinutes: 3 }])
    expect(r.taskMinutes).toBe(3)
  })

  it('完成可不给奖励（0 分钟）', () => {
    const r = calculateDailyReward(makeTasks(2, [0, 0], 2))
    expect(r.taskMinutes).toBe(0)
    expect(r.totalMinutes).toBe(5)
  })

  it('临时任务参与计算：1 固定 + 1 临时 = 2 项，触发 5 分钟额外奖励', () => {
    const tasks = [
      { completed: true, completedRewardMinutes: 2 }, // 固定任务
      { completed: true, completedRewardMinutes: 2 }, // 临时任务
    ]
    const r = calculateDailyReward(tasks)
    expect(r.completedCount).toBe(2)
    expect(r.bonusMinutes).toBe(5)
  })

  it('任务撤销：3 项完成获星后撤销 1 项，取消获星资格', () => {
    const before = calculateDailyReward(makeTasks(3, [2, 2, 2], 3))
    expect(before.starEarned).toBe(1)

    const after = calculateDailyReward(makeTasks(3, [2, 2, 2], 2))
    expect(after.totalMinutes).toBe(9)
    expect(after.starEarned).toBe(0)
  })

  it('多次重复计算：相同输入得到相同结果（确定性）', () => {
    const tasks = makeTasks(4, [2, 3, 2, 3], 4)
    const first = calculateDailyReward(tasks)
    const second = calculateDailyReward(tasks)
    expect(second).toEqual(first)
  })

  it('完成奖励与模板解耦：只使用完成时确认的奖励，不受模板影响', () => {
    // 模板默认奖励为 3 分钟，但完成时家长确认了 2 分钟
    const tasks = makeTasks(3, [2, 2, 2], 3)
    const r = calculateDailyReward(tasks)
    expect(r.taskMinutes).toBe(6)
    expect(r.totalMinutes).toBe(11)
  })
})

describe('当天整体奖励（R17）', () => {
  it('未完成任务时当天奖励不计入', () => {
    const r = calculateDailyReward([], { dayBonusMinutes: 15 })
    expect(r.totalMinutes).toBe(0)
    expect(r.dayBonusMinutes).toBe(0)
    expect(r.starEarned).toBe(0)
  })

  it('至少完成 1 项任务时计入总时长并参与获星判定', () => {
    const r = calculateDailyReward(makeTasks(1, [2], 1), { dayBonusMinutes: 10 })
    expect(r.dayBonusMinutes).toBe(10)
    expect(r.bonusMinutes).toBe(10)
    expect(r.totalMinutes).toBe(12)
    expect(r.starEarned).toBe(1)
  })

  it('当天奖励与多任务奖励可叠加', () => {
    const r = calculateDailyReward(makeTasks(2, [2, 2], 2), { dayBonusMinutes: 10 })
    expect(r.bonusMinutes).toBe(15)
    expect(r.totalMinutes).toBe(19)
    expect(r.starEarned).toBe(1)
  })

  it('总奖励恰好 10 分钟仍不获星（2 分 + 当天 8 分）', () => {
    const r = calculateDailyReward(makeTasks(1, [2], 1), { dayBonusMinutes: 8 })
    expect(r.totalMinutes).toBe(10)
    expect(r.starEarned).toBe(0)
  })

  it('负值当天奖励按 0 处理', () => {
    const r = calculateDailyReward(makeTasks(1, [2], 1), { dayBonusMinutes: -5 })
    expect(r.dayBonusMinutes).toBe(0)
    expect(r.totalMinutes).toBe(2)
  })
})
