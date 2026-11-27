import type { DayStatus } from '../types'

/**
 * 数据库表结构（PRD 第十二章）。
 * 全部表在数据库版本 1 一次性创建；后续结构变更必须走 Dexie migration（PRD 12.3），
 * 禁止通过删除数据库重新初始化来解决版本冲突。
 */

/** 孩子档案（R3：generatedThrough 记录任务生成截止日） */
export type ChildProfileRow = {
  id?: number
  name: string
  avatar: string
  /** 最近一次自动生成任务覆盖到的日期键（R3） */
  generatedThrough: string
  createdAt: string
  updatedAt: string
}

/** 任务模板 */
export type TaskTemplateRow = {
  id?: number
  childId: number
  name: string
  category: string
  emoji: string
  /** 任务奖励（分钟，1-3；完成时的默认值，R18） */
  rewardMinutes: number
  /** 出现星期：0-6，周一=0（R2） */
  weekdays: number[]
  enabled: boolean
  createdAt: string
  updatedAt: string
}

/** 每日记录 */
export type DailyRecordRow = {
  id?: number
  childId: number
  date: string
  dayStatus: DayStatus
  /** 当天整体奖励（分钟，R17）：不计入单项任务，至少完成 1 项任务时计入总时长 */
  dayBonusMinutes: number
  note: string
  createdAt: string
  updatedAt: string
  isBackfilled: boolean
}

/** 每日任务（奖励快照 + 完成时确认的实际奖励，R18） */
export type DailyTaskRow = {
  id?: number
  childId: number
  dailyRecordId: number
  date: string
  name: string
  category: string
  emoji: string
  /** 生成时任务奖励快照（分钟，1-3，完成时默认值） */
  rewardMinutesSnapshot: number
  /** 完成时的实际奖励分钟数（0-3，完成时由家长确认；未完成为 null，R18） */
  completedRewardMinutes: number | null
  completed: boolean
  completedAt: string | null
  source: 'fixed' | 'temp'
  sourceTemplateId: number | null
  createdAt: string
  updatedAt: string
  isBackfilled: boolean
}

/** 每日汇总（派生数据，可重新计算，PRD 12.1） */
export type DailySummaryRow = {
  id?: number
  childId: number
  date: string
  taskCount: number
  completedCount: number
  taskMinutes: number
  bonusMinutes: number
  totalMinutes: number
  starEarned: number
  updatedAt: string
}

/** 星星流水（Phase 3 启用，PRD 7.7） */
export type StarTransactionRow = {
  id?: number
  childId: number
  date: string
  type: 'daily_earned' | 'gift_spent' | 'manual_add' | 'manual_deduct' | 'correction' | 'reversal'
  amount: number
  balanceBefore: number
  balanceAfter: number
  sourceDailyRecordId: number | null
  giftId: number | null
  redemptionId: number | null
  relatedTransactionId: number | null
  note: string
  createdAt: string
}

/** 礼物设置（Phase 3 启用） */
export type GiftSettingRow = {
  id?: number
  childId: number
  name: string
  description: string
  image: string
  targetStars: number
  active: boolean
  createdAt: string
  updatedAt: string
}

/** 礼物兑换记录（Phase 3 启用） */
export type GiftRedemptionRow = {
  id?: number
  childId: number
  giftId: number
  giftNameSnapshot: string
  starsSpent: number
  redeemedAt: string
  status: 'confirmed'
  note: string
  createdAt: string
}

/** 每日点评 */
export type DailyCommentRow = {
  id?: number
  childId: number
  date: string
  autoComment: string
  parentComment: string
  updatedAt: string
}

/** 操作日志 */
export type OperationLogRow = {
  id?: number
  childId: number
  date: string
  action: string
  entityType: string
  entityId: number | null
  /** JSON 序列化的修改前/后数据 */
  before: string
  after: string
  createdAt: string
}
