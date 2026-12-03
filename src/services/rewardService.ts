import { db } from '../database/db'
import type { DailyRecordRow, DailySummaryRow } from '../database/schema'
import type { TaskStatus } from '../database/schema'
import { applyCarryover, type CarryoverResult } from '../engines/carryoverEngine'
import { calculateDailyReward, type RewardResult } from '../engines/rewardEngine'
import { addDays } from '../utils/dateKey'

/**
 * 奖励服务（PRD 6.4 / 12.1 / R19 / R28）
 *
 * DailySummary 为派生数据：由当天任务的当前有效状态推导，可安全重复调用，
 * 不会因重复点击而累计（PRD 6.4）。已取消的任务不计入统计（R19）。
 * 每日最多 20 分钟（R28），超出部分自动滚到次日。
 *
 * 重算可在调用方的 Dexie 事务内执行；级联重算次日也在同一事务内完成。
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

/** 重算并持久化某天的每日汇总 + 结转（R28），并级联重算次日 */
export async function recalculateDay(childId: number, date: string): Promise<DailySummaryRow> {
  return db.transaction(
    'rw',
    db.dailyTasks,
    db.dailyRecords,
    db.dailySummaries,
    async () => {
      const tasks = await db.dailyTasks
        .where('[childId+date]')
        .equals([childId, date])
        .toArray()
      const record = await ensureRecord(childId, date)

      // 1) 原始奖励（未封顶、未加结转）
      const raw = summarizeTasks(tasks, record.dayBonusMinutes ?? 0)

      // 2) 查昨日给今日的结转（没有则 0）
      const prevDate = addDays(date, -1)
      const prevRecord = await db.dailyRecords
        .where('[childId+date]')
        .equals([childId, prevDate])
        .first()
      const fromPrev = prevRecord?.carryoverToNext ?? 0

      // 3) 应用结转 → 得到封顶后计入总时长 + 今日转出到明日
      const carryover = applyCarryover({
        rawTotalMinutes: raw.totalMinutes,
        carryoverFromPrev: fromPrev,
        completedCount: raw.completedCount,
      })

      // 4) 更新今日 DailyRecord（结转字段）
      await db.dailyRecords.update(record.id!, {
        carryoverFromPrev: fromPrev,
        carryoverToNext: carryover.carryoverToNext,
        updatedAt: new Date().toISOString(),
      })

      // 5) 写 DailySummary（totalMinutes 为封顶后计入值）
      const activeCount = tasks.filter((task) => task.status !== 'cancelled').length
      const row: Omit<DailySummaryRow, 'id'> = {
        childId,
        date,
        taskCount: activeCount,
        completedCount: raw.completedCount,
        taskMinutes: raw.taskMinutes,
        bonusMinutes: raw.bonusMinutes,
        // 封顶后实际计入的总时长（结转已加在 cappedTotalMinutes 中）
        totalMinutes: carryover.cappedTotalMinutes,
        starEarned: carryover.starEarned,
        updatedAt: new Date().toISOString(),
      }
      const existing = await db.dailySummaries
        .where('[childId+date]')
        .equals([childId, date])
        .first()
      let summary: DailySummaryRow
      if (existing) {
        await db.dailySummaries.update(existing.id!, row)
        summary = { ...row, id: existing.id }
      } else {
        const id = await db.dailySummaries.add(row)
        summary = { ...row, id }
      }

      // 6) 级联：把今日结转推给明日，若明日有 DailySummary 则同步重算
      const nextDate = addDays(date, 1)
      const nextRecord = await db.dailyRecords
        .where('[childId+date]')
        .equals([childId, nextDate])
        .first()
      const nextSummaryExists = await db.dailySummaries
        .where('[childId+date]')
        .equals([childId, nextDate])
        .count()

      if (nextRecord || nextSummaryExists > 0) {
        // 确保明日 record 存在，并更新其 carryoverFromPrev
        const next = await ensureRecord(childId, nextDate)
        await db.dailyRecords.update(next.id!, {
          carryoverFromPrev: carryover.carryoverToNext,
          updatedAt: new Date().toISOString(),
        })
        // 明日已有汇总 → 递归重算明日（同事务内，级联一次）
        if (nextSummaryExists > 0) {
          await recalculateDay(childId, nextDate)
        }
      }

      return summary
    },
  )
}

/** 获取或创建每日记录（R28 补齐 carryover 字段） */
async function ensureRecord(childId: number, date: string): Promise<DailyRecordRow> {
  const existing = await db.dailyRecords.where('[childId+date]').equals([childId, date]).first()
  if (existing) return existing
  const now = new Date().toISOString()
  const id = await db.dailyRecords.add({
    childId,
    date,
    dayStatus: 'normal',
    dayBonusMinutes: 0,
    carryoverFromPrev: 0,
    carryoverToNext: 0,
    note: '',
    createdAt: now,
    updatedAt: now,
    isBackfilled: false,
  })
  return (await db.dailyRecords.get(id))!
}

/** 工具函数：外部直接应用结转（首页 / 日详情展示同一口径，不写库） */
export function applyCarryoverToRaw(
  rawResult: RewardResult,
  carryoverFromPrev: number,
): CarryoverResult {
  return applyCarryover({
    rawTotalMinutes: rawResult.totalMinutes,
    carryoverFromPrev,
    completedCount: rawResult.completedCount,
  })
}
