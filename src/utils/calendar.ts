import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import { addDays } from './dateKey'

dayjs.extend(utc)

/**
 * 月历与周计算工具（补充决议 R2：周起始为周一）
 */

/** 取日期键所属月份键，如 '2026-11-27' -> '2026-11' */
export function monthKeyOf(dateKey: string): string {
  return dateKey.slice(0, 7)
}

/** 月份键平移 delta 个月（自动跨年） */
export function shiftMonth(monthKey: string, delta: number): string {
  return dayjs
    .utc(`${monthKey}-01`)
    .add(delta, 'month')
    .format('YYYY-MM')
}

/** 月份键格式化为中文标题，如 '2026年11月' */
export function formatMonthTitle(monthKey: string): string {
  return dayjs.utc(`${monthKey}-01`).format('YYYY年M月')
}

/** 该月天数 */
export function daysInMonth(monthKey: string): number {
  return dayjs.utc(`${monthKey}-01`).daysInMonth()
}

/** 月初相对周一的偏移 0-6（周一=0，周日=6，R2） */
export function mondayOffset(monthKey: string): number {
  const first = dayjs.utc(`${monthKey}-01`)
  return (first.day() + 6) % 7
}

export type MonthCell = {
  dateKey: string
  dayOfMonth: number
  inCurrentMonth: boolean
}

/** 生成月历网格（周一开头，补齐前后月，行数为 7 的整数倍） */
export function buildMonthGrid(monthKey: string): MonthCell[] {
  const offset = mondayOffset(monthKey)
  const count = daysInMonth(monthKey)
  const cells: MonthCell[] = []
  const firstOfMonth = `${monthKey}-01`

  for (let i = 0; i < offset; i++) {
    const dateKey = dayjs
      .utc(firstOfMonth)
      .subtract(offset - i, 'day')
      .format('YYYY-MM-DD')
    cells.push({ dateKey, dayOfMonth: Number(dateKey.slice(8)), inCurrentMonth: false })
  }
  for (let day = 1; day <= count; day++) {
    cells.push({
      dateKey: `${monthKey}-${String(day).padStart(2, '0')}`,
      dayOfMonth: day,
      inCurrentMonth: true,
    })
  }
  while (cells.length % 7 !== 0) {
    const lastKey = cells[cells.length - 1].dateKey
    const dateKey = dayjs.utc(lastKey).add(1, 'day').format('YYYY-MM-DD')
    cells.push({ dateKey, dayOfMonth: Number(dateKey.slice(8)), inCurrentMonth: false })
  }
  return cells
}

/** 包含 dateKey 的周一～周日范围（R2） */
export function weekRangeOf(dateKey: string): { start: string; end: string } {
  const day = dayjs.utc(dateKey)
  const offset = (day.day() + 6) % 7
  const start = day.subtract(offset, 'day').format('YYYY-MM-DD')
  const end = dayjs.utc(start).add(6, 'day').format('YYYY-MM-DD')
  return { start, end }
}

/** 日期键在一周中的位置：0-6，周一=0（R2） */
export function mondayIndexOf(dateKey: string): number {
  return (dayjs.utc(dateKey).day() + 6) % 7
}

/** 生成 [startKey, endKey] 闭区间内的全部日期键（升序） */
export function dateKeysBetween(startKey: string, endKey: string): string[] {
  const keys: string[] = []
  let cursor = startKey
  let guard = 0
  while (cursor <= endKey && guard < 10000) {
    keys.push(cursor)
    cursor = addDays(cursor, 1)
    guard++
  }
  return keys
}
