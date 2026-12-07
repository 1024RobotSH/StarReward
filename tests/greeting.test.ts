import { describe, expect, it } from 'vitest'
import { getGreeting } from '../src/utils/greeting'

/**
 * getGreeting 按中国大陆时区（UTC+8）小时判断。
 * 下方用例中的时刻为 UTC，换算后即为括号中的北京时间。
 */
describe('getGreeting（中国大陆时区时段问候）', () => {
  it('北京时间 04:00（UTC 20:00）→ 晚上好', () => {
    expect(getGreeting('2026-12-07T20:00:00Z')).toBe('晚上好')
  })

  it('北京时间 05:00（UTC 21:00，早间边界）→ 早上好', () => {
    expect(getGreeting('2026-12-07T21:00:00Z')).toBe('早上好')
  })

  it('北京时间 11:59（UTC 03:59）→ 早上好', () => {
    expect(getGreeting('2026-12-07T03:59:00Z')).toBe('早上好')
  })

  it('北京时间 12:00（UTC 04:00，午间边界）→ 中午好', () => {
    expect(getGreeting('2026-12-07T04:00:00Z')).toBe('中午好')
  })

  it('北京时间 13:59（UTC 05:59）→ 中午好', () => {
    expect(getGreeting('2026-12-07T05:59:00Z')).toBe('中午好')
  })

  it('北京时间 14:00（UTC 06:00，下午边界）→ 下午好', () => {
    expect(getGreeting('2026-12-07T06:00:00Z')).toBe('下午好')
  })

  it('北京时间 17:59（UTC 09:59）→ 下午好', () => {
    expect(getGreeting('2026-12-07T09:59:00Z')).toBe('下午好')
  })

  it('北京时间 18:00（UTC 10:00，晚间边界）→ 晚上好', () => {
    expect(getGreeting('2026-12-07T10:00:00Z')).toBe('晚上好')
  })

  it('北京时间 23:00（UTC 15:00）→ 晚上好', () => {
    expect(getGreeting('2026-12-07T15:00:00Z')).toBe('晚上好')
  })

  it('北京时间 00:30（UTC 16:30，凌晨）→ 晚上好', () => {
    expect(getGreeting('2026-12-07T16:30:00Z')).toBe('晚上好')
  })
})
