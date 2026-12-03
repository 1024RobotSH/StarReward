import { db } from '../database/db'
import {
  computeCategoryStats,
  computePeriodStats,
  type CategoryStats,
  type PeriodStats,
  type StatDayInput,
} from '../engines/statisticsEngine'
import type { DayStatus } from '../types'
import { dateKeysBetween, daysInMonth, monthKeyOf, weekRangeOf } from '../utils/calendar'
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
  /** 当日实际获得分钟数（基础奖励 + 任务时长 + 当天奖励，不含结转与封顶） */
  earnedMinutes: number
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

/** 月历总览（每格显示用）：包含网格补齐的前后月日期，避免相邻月日期始终显示「补录」 */
export async function getMonthOverview(
  childId: number,
  monthKey: string,
): Promise<DayOverview[]> {
  const firstOfMonth = `${monthKey}-01`
  const lastOfMonth = `${monthKey}-${String(daysInMonth(monthKey)).padStart(2, '0')}`
  const start = weekRangeOf(firstOfMonth).start
  const end = weekRangeOf(lastOfMonth).end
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
      earnedMinutes: (summary?.taskMinutes ?? 0) + (summary?.bonusMinutes ?? 0),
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

export type YearStats = {
  /** 年内获得星星总数（daily_earned 流水数，每天最多 1 颗） */
  totalStars: number
  /** 获星天数（每天最多 1 颗，与总颗数一致） */
  starDays: number
  /** 有任务的正常学习日天数 */
  normalDays: number
  /** 年内最长连续正常学习天数（特殊日跳过、无任务日中断） */
  longestStreak: number
  /** 已记录天数（有每日记录的天数） */
  recordedDays: number
  /** 补录任务次数 */
  backfillCount: number
  /** 年内兑换次数 */
  redemptionCount: number
  /** 今年第一颗星的日期（YYYY-MM-DD），无则 null */
  firstStarDate: string | null
}

/** 年度统计（统计页「年」视图，去重方案 6.3） */
export async function getYearStats(childId: number, year: string): Promise<YearStats> {
  const today = todayKey()
  const yearStart = `${year}-01-01`
  const yearEnd = year === today.slice(0, 4) ? today : `${year}-12-31`
  const [records, summaries, txs, redemptions, tasks] = await Promise.all([
    db.dailyRecords
      .where('[childId+date]')
      .between([childId, yearStart], [childId, yearEnd], true, true)
      .toArray(),
    db.dailySummaries
      .where('[childId+date]')
      .between([childId, yearStart], [childId, yearEnd], true, true)
      .toArray(),
    db.starTransactions
      .where('[childId+date]')
      .between([childId, yearStart], [childId, yearEnd], true, true)
      .toArray(),
    db.giftRedemptions.where('childId').equals(childId).toArray(),
    db.dailyTasks
      .where('[childId+date]')
      .between([childId, yearStart], [childId, yearEnd], true, true)
      .toArray(),
  ])
  const recordMap = new Map(records.map((r) => [r.date, r]))
  const summaryMap = new Map(summaries.map((s) => [s.date, s]))
  let normalDays = 0
  let longest = 0
  let current = 0
  for (const date of dateKeysBetween(yearStart, yearEnd)) {
    const record = recordMap.get(date)
    const planned = summaryMap.get(date)?.taskCount ?? 0
    if (record && record.dayStatus === 'normal' && planned > 0) normalDays++
    // 最长连续：特殊日跳过、无任务日中断（与 calcStreak 口径一致）
    if ((record?.dayStatus ?? 'normal') !== 'normal') continue
    if (planned === 0) {
      current = 0
      continue
    }
    current++
    if (current > longest) longest = current
  }
  const earnedDates = txs.filter((t) => t.type === 'daily_earned').map((t) => t.date).sort()
  return {
    totalStars: earnedDates.length,
    starDays: earnedDates.length,
    normalDays,
    longestStreak: longest,
    recordedDays: records.length,
    backfillCount: tasks.filter((t) => t.isBackfilled).length,
    redemptionCount: redemptions.filter((r) => r.redeemedAt.slice(0, 4) === year).length,
    firstStarDate: earnedDates.length > 0 ? earnedDates[0] : null,
  }
}

/** 区间 [from, to] 内第一颗获星流水的日期，无则 null */
export async function getFirstStarDate(
  childId: number,
  from: string,
  to: string,
): Promise<string | null> {
  const txs = await db.starTransactions
    .where('[childId+date]')
    .between([childId, from], [childId, to], true, true)
    .toArray()
  const dates = txs.filter((t) => t.type === 'daily_earned').map((t) => t.date).sort()
  return dates.length > 0 ? dates[0] : null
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
