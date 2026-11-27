import { describe, expect, it } from 'vitest'
import { addDays, dateKeyOf, formatDateKey } from '../src/utils/dateKey'

describe('dateKey（补充决议 R1：中国大陆时区 UTC+8）', () => {
  it('北京时间午夜前一刻（UTC 15:59）仍属于前一天', () => {
    expect(dateKeyOf('2026-11-27T15:59:00Z')).toBe('2026-11-27')
  })

  it('北京时间午夜整（UTC 16:00）进入新的一天', () => {
    expect(dateKeyOf('2026-11-27T16:00:00Z')).toBe('2026-11-28')
  })

  it('北京时间午夜后（UTC 16:30）属于新的一天', () => {
    expect(dateKeyOf('2026-11-27T16:30:00Z')).toBe('2026-11-28')
  })

  it('带 +08:00 偏移的本地时间不改变日期', () => {
    expect(dateKeyOf('2026-01-01T00:00:00+08:00')).toBe('2026-01-01')
  })

  it('接收 Date 对象', () => {
    expect(dateKeyOf(new Date('2026-11-27T16:30:00Z'))).toBe('2026-11-28')
  })
})

describe('addDays', () => {
  it('跨月进位', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
  })

  it('跨月退位', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('跨年进位', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
})

describe('formatDateKey', () => {
  it('格式化为中文日期', () => {
    expect(formatDateKey('2026-11-27')).toBe('2026年11月27日')
  })
})
