import type { RewardResult } from '../engines/rewardEngine'

/** 每日状态（PRD 8.1） */
export type DayStatus = 'normal' | 'rest' | 'sick' | 'trip' | 'other'

/** 底部导航标签 */
export type TabKey = 'home' | 'calendar' | 'growth' | 'gifts'

/** 孩子档案（Phase 1 演示暂存 localStorage，Phase 2 迁移至 IndexedDB ChildProfile） */
export type ChildProfile = {
  name: string
  avatar: string
}

/** Phase 1 演示用任务项 */
export type MockTaskItem = {
  emoji: string
  name: string
  /** 总奖励分钟数（基础 + 额外） */
  rewardMinutes: number
  completed: boolean
  source: 'fixed' | 'temp'
}

/** Phase 1 演示用每日数据 */
export type MockDay = {
  dateKey: string
  status: DayStatus
  tasks: MockTaskItem[]
  result: RewardResult
  comment: string
  isBackfilled: boolean
}
