import { calculateDailyReward } from '../engines/rewardEngine'
import type { DayStatus, MockDay, MockTaskItem } from '../types'
import { generateAutoComment } from '../utils/autoComment'
import { buildMonthGrid, monthKeyOf, weekRangeOf } from '../utils/calendar'
import { addDays, todayKey } from '../utils/dateKey'

/**
 * Phase 1 演示用确定性模拟数据。
 * 同一日期键永远生成相同的数据（用于 UI 演示与验收）。
 */

const TASK_POOL = [
  { emoji: '🛏️', name: '整理床铺' },
  { emoji: '📚', name: '阅读绘本' },
  { emoji: '🧸', name: '整理玩具' },
  { emoji: '🥣', name: '按时吃饭' },
  { emoji: '🎨', name: '画画练习' },
]

/** djb2 字符串哈希 */
function hashStr(s: string): number {
  let h = 5381
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) + h + s.charCodeAt(i)) >>> 0
  }
  return h
}

/** 由字符串键生成稳定的 0~1 伪随机数 */
function seeded01(key: string): number {
  return (hashStr(key) % 1000) / 1000
}

function statusOf(dateKey: string): DayStatus {
  const r = seeded01(`${dateKey}:status`)
  if (r < 0.08) return 'sick'
  if (r < 0.16) return 'rest'
  if (r < 0.22) return 'trip'
  return 'normal'
}

function tasksOf(dateKey: string): MockTaskItem[] {
  const day = Number(dateKey.slice(8))
  const planned = 4 + Math.floor(seeded01(`${dateKey}:planned`) * 2)
  const completed = Math.max(0, planned - Math.floor(seeded01(`${dateKey}:delta`) * 3))
  return Array.from({ length: planned }, (_, i) => {
    const template = TASK_POOL[(day + i) % TASK_POOL.length]
    const extra = Math.floor(seeded01(`${dateKey}:extra:${i}`) * 3)
    return {
      emoji: template.emoji,
      name: template.name,
      rewardMinutes: 2 + extra,
      completed: i < completed,
      source: 'fixed' as const,
    }
  })
}

/** 获取某日期的演示数据（未来日期为空任务） */
export function getMockDay(dateKey: string): MockDay {
  const today = todayKey()
  const isFuture = dateKey > today
  const status = isFuture ? 'normal' : statusOf(dateKey)
  const tasks = isFuture ? [] : tasksOf(dateKey)
  const result = calculateDailyReward(tasks)
  const comment = isFuture ? '' : generateAutoComment(result.completedCount, tasks.length, status)
  const isBackfilled = !isFuture && dateKey < today && seeded01(`${dateKey}:backfill`) > 0.85
  return { dateKey, status, tasks, result, comment, isBackfilled }
}

/** 获取某月（仅当月日期）的演示数据 */
export function getMockMonth(monthKey: string): MockDay[] {
  return buildMonthGrid(monthKey)
    .filter((cell) => cell.inCurrentMonth)
    .map((cell) => getMockDay(cell.dateKey))
}

/** 获取包含 dateKey 的一周（周一至周日）演示数据 */
export function getMockWeek(dateKey: string): MockDay[] {
  const { start } = weekRangeOf(dateKey)
  return Array.from({ length: 7 }, (_, i) => getMockDay(addDays(start, i)))
}

export type PeriodStats = {
  plannedCount: number
  completedCount: number
  normalDays: number
  specialDays: number
  taskMinutes: number
  bonusMinutes: number
  totalMinutes: number
  stars: number
  /** 正常学习日完成率 0-100（R4：特殊日与无任务日不计入分母） */
  rate: number
  /** 连续正常学习日（截至范围最后一天） */
  streak: number
}

/** 聚合多日数据（R4 完成率口径） */
export function aggregateDays(days: MockDay[]): PeriodStats {
  const effective = days.filter((d) => d.tasks.length > 0)
  const normalDays = effective.filter((d) => d.status === 'normal')
  const specialDays = effective.filter((d) => d.status !== 'normal')
  const plannedCount = normalDays.reduce((sum, d) => sum + d.tasks.length, 0)
  const completedCount = normalDays.reduce((sum, d) => sum + d.result.completedCount, 0)
  const taskMinutes = normalDays.reduce((sum, d) => sum + d.result.taskMinutes, 0)
  const bonusMinutes = normalDays.reduce((sum, d) => sum + d.result.bonusMinutes, 0)
  const totalMinutes = taskMinutes + bonusMinutes
  const stars = normalDays.reduce((sum, d) => sum + d.result.starEarned, 0)
  const rate = plannedCount > 0 ? Math.round((completedCount / plannedCount) * 100) : 0
  let streak = 0
  for (let i = days.length - 1; i >= 0; i--) {
    const d = days[i]
    if (d.status === 'normal' && d.tasks.length > 0) streak++
    else break
  }
  return {
    plannedCount,
    completedCount,
    normalDays: normalDays.length,
    specialDays: specialDays.length,
    taskMinutes,
    bonusMinutes,
    totalMinutes,
    stars,
    rate,
    streak,
  }
}

export type YearTrendPoint = {
  monthKey: string
  label: string
  completionRate: number
  stars: number
  minutes: number
}

/** 年度趋势（当年 1 月至当前月，确定性生成） */
export function getMockYearTrends(): YearTrendPoint[] {
  const now = todayKey()
  const [year, month] = now.split('-').map(Number)
  const points: YearTrendPoint[] = []
  for (let m = 1; m <= month; m++) {
    const monthKey = `${year}-${String(m).padStart(2, '0')}`
    points.push({
      monthKey,
      label: `${m}月`,
      completionRate: Math.round(55 + seeded01(`${monthKey}:rate`) * 40),
      stars: Math.round(12 + seeded01(`${monthKey}:stars`) * 14),
      minutes: Math.round(280 + seeded01(`${monthKey}:minutes`) * 180),
    })
  }
  return points
}

/** 当前月演示数据的月份键（Growth 页使用） */
export function currentMonthKey(): string {
  return monthKeyOf(todayKey())
}
