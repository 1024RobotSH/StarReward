/**
 * 奖励计算引擎（PRD 第六章 + 补充决议 R17/R18/R19）
 *
 * 纯函数实现，不依赖数据库与 UI。三类奖励构成（R19）：
 * - 基础奖励：完成 2 项及以上 +5 分钟，否则 0。
 * - 任务时长：所有完成任务时长之和 —— 每项基础 2 分钟 + 单个任务的额外奖励（0-3 分钟）。
 * - 当天奖励（R17）：家长为某天设置（0-5 分钟，默认 0），至少完成 1 项任务时计入。
 * - 获星条件：当天总奖励严格大于 10 分钟（恰好 10 分钟不获星），每天最多 1 颗。
 * - 奖励结果只由当天任务的当前有效状态推导，与点击次数无关（PRD 6.4）。
 */

export const REWARD_RULES = {
  /** 每项完成任务的基础时长（分钟） */
  baseTaskMinutes: 2,
  /** 单个任务的额外奖励可选值（分钟）：0/1/2/3，最长 3 分钟 */
  taskExtraOptions: [0, 1, 2, 3] as const,
  /** 创建任务时默认的额外奖励（分钟，0 = 完成即基础 2 分钟） */
  defaultTaskExtraMinutes: 0,
  /** 基础奖励（分钟）：完成 2 项及以上 */
  multiTaskBonusMinutes: 5,
  /** 触发基础奖励的最少完成任务数 */
  multiTaskBonusThreshold: 2,
  /** 当天奖励可选值（分钟）：0-5，最长 5 分钟，默认 0（R19） */
  dayBonusOptions: [0, 1, 2, 3, 4, 5] as const,
  /** 获星门槛：总奖励分钟数（严格大于才获星） */
  starThresholdMinutes: 10,
  /** 每日星星上限 */
  dailyStarLimit: 1,
} as const

export type RewardTaskInput = {
  /** 是否完成（已取消的任务不参与计算） */
  completed: boolean
  /** 该任务的额外奖励分钟数（0-3） */
  extraMinutes: number
}

export type RewardOptions = {
  /** 当天奖励（分钟，0-5）；至少完成 1 项任务时才计入（R17） */
  dayBonusMinutes?: number
}

export type RewardResult = {
  completedCount: number
  /** 任务时长：所有完成任务的基础 2 分钟 + 额外奖励之和 */
  taskMinutes: number
  /** 基础奖励（完成 2 项及以上 = 5 分钟，否则 0） */
  baseBonusMinutes: number
  /** 实际计入的当天奖励（0 或设置值，取决于是否至少完成 1 项） */
  dayBonusMinutes: number
  /** 额外奖励合计：基础奖励 + 当天奖励 */
  bonusMinutes: number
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
  const taskMinutes = completedTasks.reduce(
    (sum, task) => sum + REWARD_RULES.baseTaskMinutes + task.extraMinutes,
    0,
  )
  const baseBonusMinutes =
    completedCount >= REWARD_RULES.multiTaskBonusThreshold
      ? REWARD_RULES.multiTaskBonusMinutes
      : 0
  const configuredDayBonus = Math.max(0, options.dayBonusMinutes ?? 0)
  // R17：当天奖励仅在至少完成 1 项任务时计入
  const dayBonusMinutes = completedCount >= 1 ? configuredDayBonus : 0
  const bonusMinutes = baseBonusMinutes + dayBonusMinutes
  const totalMinutes = taskMinutes + bonusMinutes
  const starEarned = totalMinutes > REWARD_RULES.starThresholdMinutes ? 1 : 0
  return {
    completedCount,
    taskMinutes,
    baseBonusMinutes,
    dayBonusMinutes,
    bonusMinutes,
    totalMinutes,
    starEarned,
  }
}
