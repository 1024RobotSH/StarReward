import type { DayStatus } from '../types'

/** 应用版本（重要更新在设置页展示，PRD 16.5） */
export const APP_VERSION = '1.0.2'

/** 每日状态展示元数据（PRD 8.1） */
export const DAY_STATUS_META: Record<DayStatus, { label: string; emoji: string }> = {
  normal: { label: '正常学习日', emoji: '📚' },
  rest: { label: '休息日', emoji: '😴' },
  sick: { label: '生病', emoji: '🤒' },
  trip: { label: '外出/旅游', emoji: '✈️' },
  other: { label: '特殊情况', emoji: '📌' },
}

/** 周标题：周一开头（补充决议 R2） */
export const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']

/** 任务分类 */
export const TASK_CATEGORIES = ['生活', '学习', '习惯', '其他'] as const

/**
 * 任务 Emoji 备选。
 * 兼容性约束：全部为 Emoji ≤ 12.0（2019 年）的经典码点，
 * 旧版 iOS 均可正常显示（新版 🪥🪴 等码点会显示为方框）。
 */
export const TASK_EMOJIS = [
  '🛏️', '📚', '🧸', '🥣', '🎨', '🚿',
  '🧼', '🦷', '🏃', '🥋', '📝', '🧹',
  '🌱', '🎹', '🧩', '⚽', '🏀', '🚲',
  '🎻', '👕', '🧦', '🐕', '🎒', '💤',
]

/**
 * 孩子头像备选：12 生肖（按生肖顺序），与小朋友的生肖属性对应。
 * 历史头像（🦁🐻🐼🦊🐨）不再展示在选择器中，已保存的孩子头像仍正常显示。
 */
export const CHILD_AVATARS = [
  '🐭', '🐮', '🐯', '🐰', '🐲', '🐍',
  '🐴', '🐑', '🐵', '🐓', '🐶', '🐷',
]

/** 生肖名称（与 CHILD_AVATARS 顺序一致） */
export const ZODIAC_NAMES: Record<string, string> = {
  '🐭': '鼠',
  '🐮': '牛',
  '🐯': '虎',
  '🐰': '兔',
  '🐲': '龙',
  '🐍': '蛇',
  '🐴': '马',
  '🐑': '羊',
  '🐵': '猴',
  '🐓': '鸡',
  '🐶': '狗',
  '🐷': '猪',
}

/** 礼物 Emoji 备选（全部为 Emoji ≤ 12.0 经典码点，兼容旧版 iOS） */
export const GIFT_EMOJIS = ['🎁', '🧸', '📚', '🚲', '🎨', '🎈', '🧩', '🍰', '🚂', '🛴', '🎮', '⚽']
