/**
 * 奖励计算引擎（PRD 第六章 + 补充决议 R17）
 *
 * 纯函数实现，不依赖数据库与 UI：
 * - 每完成一项任务，获得该任务的奖励分钟数（基础 + 额外）。
 * - 完成 2 项及以上，额外奖励 5 分钟（多任务奖励）。
 * - 当天整体奖励（dayBonusMinutes）：家长为某天设置的额外奖励，不计入单项任务，
 *   仅当当天至少完成 1 项任务时计入总时长（R17）。
 * - 当天总奖励严格大于 10 分钟时，获得 1 颗星星（10 分钟整不获星）。
 * - 每天最多获得 1 颗星星。
 * - 奖励结果只由当天任务的当前有效状态推导，与点击次数无关（PRD 6.4）。
 */

export const REWARD_RULES = {
  /** 单项基础奖励（分钟） */
  baseRewardMinutes: 2,
  /** 单项额外奖励可选值（+0/+1/+2 分钟） */
  extraRewardOptions: [0, 1, 2] as const,
  /** 多任务额外奖励（分钟） */
  multiTaskBonusMinutes: 5,
  /** 触发多任务额外奖励的最少完成任务数 */
  multiTaskBonusThreshold: 2,
  /** 当天整体奖励的可选值（R17） */
  dayBonusOptions: [0, 5, 10, 15] as const,
  /** 获星门槛：总奖励分钟数（严格大于才获星） */
  starThresholdMinutes: 10,
  /** 每日星星上限 */
  dailyStarLimit: 1,
} as const

export type RewardTaskInput = {
  /** 是否完成 */
  completed: boolean
  /** 该任务的总奖励分钟数（基础 + 额外，来自历史快照） */
  rewardMinutes: number
}

export type RewardOptions = {
  /** 当天整体奖励（分钟，R17）；至少完成 1 项任务时才计入 */
  dayBonusMinutes?: number
}

export type RewardResult = {
  completedCount: number
  taskMinutes: number
  /** 额外奖励合计：多任务奖励 + 计入的当天奖励 */
  bonusMinutes: number
  /** 实际计入的当天奖励（0 或设置值，取决于是否至少完成 1 项） */
  dayBonusMinutes: number
  totalMinutes: number
  /** 0 或 1（每日上限 1 颗） */
  starEarned: number
}

export function calculateDailyReward(
  tasks: readonly RewardTaskInput[],
  options: RewardOptions = {},
): RewardResult {
  const completedTasks = tasks.filter((task) => task.completed)
  const completedCount = completedTasks.length
  const taskMinutes = completedTasks.reduce((sum, task) => sum + task.rewardMinutes, 0)
  const multiTaskBonus =
    completedCount >= REWARD_RULES.multiTaskBonusThreshold
      ? REWARD_RULES.multiTaskBonusMinutes
      : 0
  const configuredDayBonus = Math.max(0, options.dayBonusMinutes ?? 0)
  // R17：当天整体奖励仅在至少完成 1 项任务时计入
  const dayBonusMinutes = completedCount >= 1 ? configuredDayBonus : 0
  const bonusMinutes = multiTaskBonus + dayBonusMinutes
  const totalMinutes = taskMinutes + bonusMinutes
  const starEarned = totalMinutes > REWARD_RULES.starThresholdMinutes ? 1 : 0
  return { completedCount, taskMinutes, bonusMinutes, dayBonusMinutes, totalMinutes, starEarned }
}
