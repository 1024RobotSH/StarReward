import { describe, expect, it } from 'vitest'
import {
  buildMonthGrid,
  dateKeysBetween,
  daysInMonth,
  formatMonthTitle,
  mondayIndexOf,
  mondayOffset,
  monthKeyOf,
  shiftMonth,
  weekRangeOf,
} from '../src/utils/calendar'

describe('calendar 工具（补充决议 R2：周一为一周起始）', () => {
  it('monthKeyOf 提取月份键', () => {
    expect(monthKeyOf('2026-11-27')).toBe('2026-11')
  })

  it('shiftMonth 跨年平移', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-11', 1)).toBe('2026-12')
  })

  it('formatMonthTitle 中文月份标题', () => {
    expect(formatMonthTitle('2026-11')).toBe('2026年11月')
  })

  it('daysInMonth 处理平年二月与大小月', () => {
    expect(daysInMonth('2026-02')).toBe(28)
    expect(daysInMonth('2026-01')).toBe(31)
    expect(daysInMonth('2026-04')).toBe(30)
  })

  it('2026-11 月初为周日，周一偏移为 6', () => {
    expect(mondayOffset('2026-11')).toBe(6)
  })

  it('2026-11 月历网格共 42 格（6 周），首格为 2026-10-26（周一）', () => {
    const grid = buildMonthGrid('2026-11')
    expect(grid).toHaveLength(42)
    expect(grid[0].dateKey).toBe('2026-10-26')
    expect(grid[0].inCurrentMonth).toBe(false)
    expect(grid[6].dateKey).toBe('2026-11-01')
    expect(grid[6].inCurrentMonth).toBe(true)
    expect(grid[41].dateKey).toBe('2026-12-06')
  })

  it('2026-02 月历网格共 35 格（5 周）', () => {
    const grid = buildMonthGrid('2026-02')
    expect(grid).toHaveLength(35)
    expect(grid[0].dateKey).toBe('2026-01-26')
  })

  it('weekRangeOf：周五归入本周周一到周日', () => {
    expect(weekRangeOf('2026-11-27')).toEqual({ start: '2026-11-23', end: '2026-11-29' })
  })

  it('weekRangeOf：周一当天范围从自身开始', () => {
    expect(weekRangeOf('2026-11-23')).toEqual({ start: '2026-11-23', end: '2026-11-29' })
  })

  it('weekRangeOf：跨月周', () => {
    expect(weekRangeOf('2026-12-03')).toEqual({ start: '2026-11-30', end: '2026-12-06' })
  })
})

describe('mondayIndexOf（R2：周一=0）', () => {
  it('周一为 0', () => {
    expect(mondayIndexOf('2026-11-23')).toBe(0)
  })

  it('周五为 4', () => {
    expect(mondayIndexOf('2026-11-27')).toBe(4)
  })

  it('周日为 6', () => {
    expect(mondayIndexOf('2026-11-29')).toBe(6)
  })
})

describe('dateKeysBetween', () => {
  it('同一天只返回一个日期', () => {
    expect(dateKeysBetween('2026-11-27', '2026-11-27')).toEqual(['2026-11-27'])
  })

  it('跨月范围', () => {
    expect(dateKeysBetween('2026-11-30', '2026-12-02')).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ])
  })

  it('起点晚于终点返回空数组', () => {
    expect(dateKeysBetween('2026-12-02', '2026-11-30')).toEqual([])
  })
})
