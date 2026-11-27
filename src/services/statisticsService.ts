import { db } from '../database/db'
import {
  computeCategoryStats,
  computePeriodStats,
  type CategoryStats,
  type PeriodStats,
  type StatDayInput,
} from '../engines/statisticsEngine'
import type { DayStatus } from '../types'
import { dateKeysBetween, monthKeyOf, weekRangeOf } from '../utils/calendar'
import { todayKey } from '../utils/dateKey'

/**
 * 统计服务（PRD 第十章）：
 * 读取原始数据（DailyRecords/DailySummaries/星星流水/兑换记录），
 * 交由 statisticsEngine 纯函数计算；统计数据不缓存，始终可重算（PRD 10.5）。
 */

export type DayOverview = {
  dateKey: string
  status: DayStatus
  plannedCount: number
  completedCount: number
  totalMinutes: number
  starEarned: number
  hasData: boolean
}

/** 某天的统计输入（无记录时为空输入，不计入任何口径） */
export async function getDayInput(childId: number, date: string): Promise<StatDayInput> {
  const [record, summary] = await Promise.all([
    db.dailyRecords.where('[childId+date]').equals([childId, date]).first(),
    db.dailySummaries.where('[childId+date]').equals([childId, date]).first(),
  ])
  return {
    date,
    status: record?.dayStatus ?? 'normal',
    plannedCount: summary?.taskCount ?? 0,
    completedCount: summary?.completedCount ?? 0,
    taskMinutes: summary?.taskMinutes ?? 0,
    bonusMinutes: summary?.bonusMinutes ?? 0,
    totalMinutes: summary?.totalMinutes ?? 0,
    starEarned: summary?.starEarned ?? 0,
  }
}

/** 日/周/月统计输入（周为周一至周日，R2；不包含未来日期） */
export async function getPeriodInputs(
  childId: number,
  anchor: string,
  period: 'day' | 'week' | 'month',
): Promise<StatDayInput[]> {
  const today = todayKey()
  let dates: string[]
  if (period === 'day') {
    dates = [anchor]
  } else if (period === 'week') {
    const { start, end } = weekRangeOf(anchor)
    dates = dateKeysBetween(start, end)
  } else {
    const monthKey = monthKeyOf(anchor)
    dates = dateKeysBetween(`${monthKey}-01`, `${monthKey}-31`).filter((d) =>
      d.startsWith(monthKey),
    )
  }
  dates = dates.filter((d) => d <= today)
  return Promise.all(dates.map((d) => getDayInput(childId, d)))
}

/** 月历总览（每格显示用） */
export async function getMonthOverview(
  childId: number,
  monthKey: string,
): Promise<DayOverview[]> {
  const start = `${monthKey}-01`
  const end = `${monthKey}-31`
  const [records, summaries] = await Promise.all([
    db.dailyRecords
      .where('[childId+date]')
      .between([childId, start], [childId, end], true, true)
      .toArray(),
    db.dailySummaries
      .where('[childId+date]')
      .between([childId, start], [childId, end], true, true)
      .toArray(),
  ])
  const summaryMap = new Map(summaries.map((s) => [s.date, s]))
  return records.map((record) => {
    const summary = summaryMap.get(record.date)
    return {
      dateKey: record.date,
      status: record.dayStatus,
      plannedCount: summary?.taskCount ?? 0,
      completedCount: summary?.completedCount ?? 0,
      totalMinutes: summary?.totalMinutes ?? 0,
      starEarned: summary?.starEarned ?? 0,
      hasData: true,
    }
  })
}

export type YearPoint = {
  monthKey: string
  label: string
  rate: number
  stars: number
  minutes: number
  redemptions: number
}

/** 年度趋势（PRD 10.4）：每月完成率/获星/奖励时长/兑换数量 */
export async function getYearTrend(childId: number, year: string): Promise<YearPoint[]> {
  const today = todayKey()
  const currentMonth = Number(today.slice(5, 7))
  const redemptions = await db.giftRedemptions.where('childId').equals(childId).toArray()
  const points: YearPoint[] = []
  for (let month = 1; month <= 12; month++) {
    if (year === today.slice(0, 4) && month > currentMonth) break
    const monthKey = `${year}-${String(month).padStart(2, '0')}`
    const stats: PeriodStats = computePeriodStats(
      await getPeriodInputs(childId, `${monthKey}-01`, 'month'),
    )
    const txs = await db.starTransactions
      .where('[childId+date]')
      .between([childId, `${monthKey}-01`], [childId, `${monthKey}-31`], true, true)
      .toArray()
    points.push({
      monthKey,
      label: `${month}月`,
      rate: stats.rate,
      stars: txs.filter((t) => t.type === 'daily_earned').length,
      minutes: stats.totalMinutes,
      redemptions: redemptions.filter((r) => r.redeemedAt.slice(0, 7) === monthKey).length,
    })
  }
  return points
}

/** 某月补录任务数 */
export async function getMonthBackfillCount(childId: number, monthKey: string): Promise<number> {
  const tasks = await db.dailyTasks
    .where('[childId+date]')
    .between([childId, `${monthKey}-01`], [childId, `${monthKey}-31`], true, true)
    .toArray()
  return tasks.filter((t) => t.isBackfilled).length
}

/** 某月任务分类统计（PRD 10.4） */
export async function getMonthCategoryStats(
  childId: number,
  monthKey: string,
): Promise<CategoryStats[]> {
  const tasks = await db.dailyTasks
    .where('[childId+date]')
    .between([childId, `${monthKey}-01`], [childId, `${monthKey}-31`], true, true)
    .toArray()
  return computeCategoryStats(
    tasks
      .filter((t) => t.status !== 'cancelled')
      .map((t) => ({ category: t.category, completed: t.status === 'done' })),
  )
}
