import type { DayStatus } from '../types'

/**
 * 统计引擎（PRD 第十章 + 补充决议 R4）。
 * 纯函数实现，不依赖数据库与 UI。
 *
 * 口径：
 * - 完成率仅统计正常学习日：分子 = 正常学习日已完成任务数（固定 + 临时），
 *   分母 = 正常学习日任务总数（固定 + 临时，R4）。
 * - 特殊状态日与无任务日不计入完成率分母，也不计为 0%。
 * - 星星与奖励分钟统计全部有效日（特殊状态日同样可获星，R11）。
 */

export type StatDayInput = {
  date: string
  status: DayStatus
  plannedCount: number
  completedCount: number
  taskMinutes: number
  bonusMinutes: number
  totalMinutes: number
  starEarned: number
}

export type PeriodStats = {
  /** 有任务的正常学习日数量（计入完成率分母） */
  normalDays: number
  /** 有任务的特殊状态日数量 */
  specialDays: number
  plannedCount: number
  completedCount: number
  taskMinutes: number
  bonusMinutes: number
  totalMinutes: number
  stars: number
  /** 正常学习日完成率 0-100（R4） */
  rate: number
  /** 连续正常学习日（PRD 10.4） */
  streak: number
}

export function computePeriodStats(days: StatDayInput[]): PeriodStats {
  const effective = days.filter((day) => day.plannedCount > 0)
  const normal = effective.filter((day) => day.status === 'normal')
  const normalPlanned = normal.reduce((sum, day) => sum + day.plannedCount, 0)
  const normalCompleted = normal.reduce((sum, day) => sum + day.completedCount, 0)
  return {
    normalDays: normal.length,
    specialDays: effective.length - normal.length,
    plannedCount: effective.reduce((sum, day) => sum + day.plannedCount, 0),
    completedCount: effective.reduce((sum, day) => sum + day.completedCount, 0),
    taskMinutes: effective.reduce((sum, day) => sum + day.taskMinutes, 0),
    bonusMinutes: effective.reduce((sum, day) => sum + day.bonusMinutes, 0),
    totalMinutes: effective.reduce((sum, day) => sum + day.totalMinutes, 0),
    stars: effective.reduce((sum, day) => sum + day.starEarned, 0),
    rate: normalPlanned > 0 ? Math.round((normalCompleted / normalPlanned) * 100) : 0,
    streak: calcStreak(days),
  }
}

/**
 * 连续正常学习日（PRD 10.4）：
 * - 特殊状态日（生病/休息/外出）跳过，不中断连续记录。
 * - 无任务日中断（不属于正常学习日）。
 * 从数据末尾向前统计。
 */
export function calcStreak(days: StatDayInput[]): number {
  let streak = 0
  for (let i = days.length - 1; i >= 0; i--) {
    const day = days[i]
    if (day.status !== 'normal') continue
    if (day.plannedCount === 0) break
    streak++
  }
  return streak
}

export type CategoryStats = {
  category: string
  planned: number
  completed: number
}

/** 任务分类统计（按计划数降序） */
export function computeCategoryStats(
  tasks: { category: string; completed: boolean }[],
): CategoryStats[] {
  const map = new Map<string, CategoryStats>()
  for (const task of tasks) {
    const entry = map.get(task.category) ?? { category: task.category, planned: 0, completed: 0 }
    entry.planned++
    if (task.completed) entry.completed++
    map.set(task.category, entry)
  }
  return [...map.values()].sort((a, b) => b.planned - a.planned)
}
