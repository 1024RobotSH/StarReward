import { useEffect, useState } from 'react'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import { CHINA_UTC_OFFSET_HOURS } from './dateKey'

dayjs.extend(utc)

/**
 * 按中国大陆时区（UTC+8，无夏令时）的当前小时返回时段问候语。
 * 与 dateKey 的时区口径保持一致，避免设备时区不同导致问候错位。
 *
 * 时段划分：
 *   05:00–11:59  早上好
 *   12:00–13:59  中午好
 *   14:00–17:59  下午好
 *   18:00–次日04:59  晚上好
 */
export function getGreeting(instant: Date | number | string = Date.now()): string {
  const hour = dayjs.utc(instant).add(CHINA_UTC_OFFSET_HOURS, 'hour').hour()

  if (hour >= 5 && hour < 12) return '早上好'
  if (hour >= 12 && hour < 14) return '中午好'
  if (hour >= 14 && hour < 18) return '下午好'
  return '晚上好'
}

/**
 * 根据当前时间返回问候语，并在小时切换时自动刷新。
 * 每分钟更新一次，确保跨时段后无需手动刷新页面。
 */
export function useGreeting(): string {
  const [greeting, setGreeting] = useState(() => getGreeting())

  useEffect(() => {
    const id = window.setInterval(() => {
      setGreeting(getGreeting())
    }, 60_000)
    return () => window.clearInterval(id)
  }, [])

  return greeting
}
