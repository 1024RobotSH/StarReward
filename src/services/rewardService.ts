import { db } from '../database/db'
import type { DailySummaryRow } from '../database/schema'
import type { TaskStatus } from '../database/schema'
import { calculateDailyReward, type RewardResult } from '../engines/rewardEngine'

/**
 * 奖励服务（PRD 6.4 / 12.1 / R19）
 *
 * DailySummary 为派生数据：由当天任务的当前有效状态推导，可安全重复调用，
 * 不会因重复点击而累计（PRD 6.4）。已取消的任务不计入统计（R19）。
 * 重算可在调用方的 Dexie 事务内执行。
 */

export type SummarizableTask = {
  status: TaskStatus
  completedExtraMinutes: number | null
}

/** 将每日任务（基础 2 分钟 + 额外奖励，R19）与当天奖励（R17）转为引擎输入并计算 */
export function summarizeTasks(
  tasks: readonly SummarizableTask[],
  dayBonusMinutes = 0,
): RewardResult {
  return calculateDailyReward(
    tasks
      .filter((task) => task.status !== 'cancelled')
      .map((task) => ({
        completed: task.status === 'done',
        extraMinutes: task.status === 'done' ? (task.completedExtraMinutes ?? 0) : 0,
      })),
    { dayBonusMinutes },
  )
}

/** 重算并持久化某天的每日汇总（已取消任务不计入任务数与完成数，R19） */
export async function recalculateDay(childId: number, date: string): Promise<DailySummaryRow> {
  const tasks = await db.dailyTasks.where('[childId+date]').equals([childId, date]).toArray()
  const record = await db.dailyRecords.where('[childId+date]').equals([childId, date]).first()
  const result = summarizeTasks(tasks, record?.dayBonusMinutes ?? 0)
  const activeCount = tasks.filter((task) => task.status !== 'cancelled').length
  const row: Omit<DailySummaryRow, 'id'> = {
    childId,
    date,
    taskCount: activeCount,
    completedCount: result.completedCount,
    taskMinutes: result.taskMinutes,
    bonusMinutes: result.bonusMinutes,
    totalMinutes: result.totalMinutes,
    starEarned: result.starEarned,
    updatedAt: new Date().toISOString(),
  }
  const existing = await db.dailySummaries
    .where('[childId+date]')
    .equals([childId, date])
    .first()
  if (existing) {
    await db.dailySummaries.update(existing.id!, row)
    return { ...row, id: existing.id }
  }
  const id = await db.dailySummaries.add(row)
  return { ...row, id }
}
