/**
 * 每日奖励结转引擎（R28，2026-11-29）
 *
 * 每日奖励上限 20 分钟，超出部分自动滚到次日，影响次日累计但不影响次日正常任务。
 *
 * 纯函数实现，不依赖数据库与 UI。与 rewardEngine 解耦：
 * - rewardEngine.calculateDailyReward 返回单日原始奖励（未封顶、未加结转）
 * - carryoverEngine 基于原始奖励 + 昨日结转 + 封顶规则，算出实际计入总时长
 *
 * 规则：
 *   capped = min(rawTotal + carryoverFromPrev, DAILY_MINUTES_CAP)
 *   carryoverToNext = max(rawTotal + carryoverFromPrev - DAILY_MINUTES_CAP, 0)
 *
 * 获星条件：计入后的 capped 总时长严格大于 10 分钟，且当天至少完成 1 项任务
 * （结转只增加可观看时长，不能替代孩子完成任务本身）。
 */

export const CARRYOVER_RULES = {
  /** 每日奖励上限（分钟） */
  dailyMinutesCap: 20,
} as const

export type CarryoverInput = {
  /** rewardEngine 算出的原始奖励结果（未封顶、未加结转） */
  rawTotalMinutes: number
  /** 昨日结转过来的分钟数（默认 0） */
  carryoverFromPrev: number
  /** 当天完成任务数（至少 1 项才可获星） */
  completedCount: number
}

export type CarryoverResult = {
  /** 原始总时长（来自 rewardEngine，未封顶） */
  rawTotalMinutes: number
  /** 昨日结转 */
  carryoverFromPrev: number
  /** 封顶后实际计入的总时长 */
  cappedTotalMinutes: number
  /** 今日转出到明日的分钟数 */
  carryoverToNext: number
  /** 封顶 + 结转后的获星判断 */
  starEarned: number
}

const STAR_THRESHOLD = 10

export function applyCarryover(input: CarryoverInput): CarryoverResult {
  const raw = Math.max(0, input.rawTotalMinutes)
  const fromPrev = Math.max(0, input.carryoverFromPrev)
  const combined = raw + fromPrev
  const cap = CARRYOVER_RULES.dailyMinutesCap
  const capped = Math.min(combined, cap)
  const toNext = Math.max(combined - cap, 0)
  return {
    rawTotalMinutes: raw,
    carryoverFromPrev: fromPrev,
    cappedTotalMinutes: capped,
    carryoverToNext: toNext,
    starEarned: capped > STAR_THRESHOLD && input.completedCount > 0 ? 1 : 0,
  }
}
