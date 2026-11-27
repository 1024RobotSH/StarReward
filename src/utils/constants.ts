import type { DayStatus } from '../types'

/** 应用版本（重要更新在设置页展示，PRD 16.5） */
export const APP_VERSION = '1.0.0'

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

/** 任务分类 */
export const TASK_CATEGORIES = ['生活', '学习', '习惯', '其他'] as const

/** 任务 Emoji 备选 */
export const TASK_EMOJIS = ['🛏️', '📚', '🧸', '🥣', '🎨', '🚿', '🪥', '🏃', '📝', '🧹', '🪴', '🎹']

/** 孩子头像备选 */
export const CHILD_AVATARS = ['🦁', '🐰', '🐻', '🐼', '🦊', '🐨', '🐯', '🐶']

/** 礼物 Emoji 备选 */
export const GIFT_EMOJIS = ['🎁', '🧸', '📚', '🚲', '🎨', '🪀', '🧩', '🍰']
