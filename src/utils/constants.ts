import type { DayStatus } from '../types'

/** 每日状态展示元数据（PRD 8.1） */
export const DAY_STATUS_META: Record<DayStatus, { label: string; emoji: string }> = {
  normal: { label: '正常学习日', emoji: '📚' },
  rest: { label: '休息日', emoji: '😴' },
  sick: { label: '生病', emoji: '🩹' },
  trip: { label: '外出/旅游', emoji: '✈️' },
  other: { label: '特殊情况', emoji: '📌' },
}

/** 周标题：周一开头（补充决议 R2） */
export const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']
