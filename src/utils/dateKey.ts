import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'

dayjs.extend(utc)

/**
 * 日期键工具（补充决议 R1）
 *
 * 所有业务日期键统一使用 YYYY-MM-DD 字符串格式，
 * 按中国大陆时区（Asia/Shanghai，UTC+8）确定"今天"。
 * 中国无夏令时，使用固定 UTC+8 偏移，不依赖设备时区。
 */

/** 中国大陆时区固定偏移小时数（无夏令时） */
export const CHINA_UTC_OFFSET_HOURS = 8

/** 将任意时刻转换为中国大陆时区的 YYYY-MM-DD 日期键 */
export function dateKeyOf(instant: Date | number | string): string {
  return dayjs
    .utc(instant)
    .add(CHINA_UTC_OFFSET_HOURS, 'hour')
    .format('YYYY-MM-DD')
}

/** 今天的日期键（中国大陆时区） */
export function todayKey(): string {
  return dateKeyOf(Date.now())
}

/** 日期键加减天数（自动处理跨月、跨年） */
export function addDays(key: string, delta: number): string {
  return dayjs.utc(key).add(delta, 'day').format('YYYY-MM-DD')
}

/** 日期键格式化为中文展示，如 2026年11月27日 */
export function formatDateKey(key: string): string {
  return dayjs.utc(key).format('YYYY年M月D日')
}
