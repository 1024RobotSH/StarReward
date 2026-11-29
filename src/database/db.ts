import Dexie, { type EntityTable } from 'dexie'
import type {
  ChildProfileRow,
  DailyCommentRow,
  DailyRecordRow,
  DailySummaryRow,
  DailyTaskRow,
  GiftRedemptionRow,
  GiftSettingRow,
  OperationLogRow,
  StarTransactionRow,
  TaskTemplateRow,
} from './schema'

export const DB_NAME = 'star-reward-house'
/** 数据库版本：结构变更必须递增版本并编写迁移（PRD 12.3） */
export const DB_VERSION = 5

class StarRewardDB extends Dexie {
  childProfiles!: EntityTable<ChildProfileRow, 'id'>
  taskTemplates!: EntityTable<TaskTemplateRow, 'id'>
  dailyRecords!: EntityTable<DailyRecordRow, 'id'>
  dailyTasks!: EntityTable<DailyTaskRow, 'id'>
  dailySummaries!: EntityTable<DailySummaryRow, 'id'>
  starTransactions!: EntityTable<StarTransactionRow, 'id'>
  giftSettings!: EntityTable<GiftSettingRow, 'id'>
  giftRedemptions!: EntityTable<GiftRedemptionRow, 'id'>
  dailyComments!: EntityTable<DailyCommentRow, 'id'>
  operationLogs!: EntityTable<OperationLogRow, 'id'>

  constructor() {
    super(DB_NAME)
    this.version(1).stores({
      childProfiles: '++id, name',
      taskTemplates: '++id, childId, enabled',
      dailyRecords: '++id, [childId+date], date',
      // [childId+date+sourceTemplateId] 唯一索引保证固定任务生成幂等；
      // 临时任务 sourceTemplateId 为 null，复合键含 null 的条目不进入该索引，不受唯一性限制
      dailyTasks: '++id, [childId+date], &[childId+date+sourceTemplateId], completed',
      dailySummaries: '++id, [childId+date], date',
      starTransactions: '++id, [childId+date], date, type, sourceDailyRecordId',
      giftSettings: '++id, childId, active',
      giftRedemptions: '++id, childId, giftId',
      dailyComments: '++id, [childId+date], date',
      operationLogs: '++id, [childId+date], action',
    })

    // v2（R17）：每日记录增加当天整体奖励字段，旧数据补 0（保留已有数据，禁止删库重建）
    this.version(2)
      .stores({
        dailyRecords: '++id, [childId+date], date',
      })
      .upgrade(async (tx) => {
        await tx
          .table('dailyRecords')
          .toCollection()
          .modify((record) => {
            record.dayBonusMinutes = 0
          })
      })

    // v3（R18）：完成时奖励模型 —— 模板与任务改为单一奖励值（1-3 分钟），
    // 旧数据按 基础+额外 换算并封顶 3 分钟（保留已有数据）
    this.version(3)
      .stores({
        dailyTasks: '++id, [childId+date], &[childId+date+sourceTemplateId], completed',
        taskTemplates: '++id, childId, enabled',
      })
      .upgrade(async (tx) => {
        const clampReward = (value: unknown): number =>
          Math.max(1, Math.min(3, Math.round(Number(value) || 2)))
        await tx
          .table('dailyTasks')
          .toCollection()
          .modify((task) => {
            const legacy = Number(task.baseRewardSnapshot ?? 0) + Number(task.extraRewardSnapshot ?? 0)
            task.rewardMinutesSnapshot = clampReward(legacy)
            task.completedRewardMinutes = task.completed ? clampReward(legacy) : null
          })
        await tx
          .table('taskTemplates')
          .toCollection()
          .modify((template) => {
            const legacy = Number(template.baseReward ?? 0) + Number(template.extraReward ?? 0)
            template.rewardMinutes = clampReward(legacy)
          })
      })

    // v4（R19）：任务状态与三分类奖励 ——
    // 任务增加状态（完成/未完成/取消）；奖励语义改为"额外奖励（0-3）"，
    // 每项完成任务另有基础 2 分钟；当天奖励上限改为 5 分钟
    this.version(4)
      .stores({
        dailyTasks: '++id, [childId+date], &[childId+date+sourceTemplateId], completed, status',
        taskTemplates: '++id, childId, enabled',
      })
      .upgrade(async (tx) => {
        const clampExtra = (value: unknown): number =>
          Math.max(0, Math.min(3, Math.round(Number(value) || 0)))
        await tx
          .table('dailyTasks')
          .toCollection()
          .modify((task) => {
            task.status = task.completed ? 'done' : 'pending'
            // 旧 completedRewardMinutes 为完成总时长（含基础 2 分钟）→ 换算为额外奖励
            task.completedExtraMinutes = task.completed
              ? clampExtra(Number(task.completedRewardMinutes ?? 2) - 2)
              : null
            // 旧快照为完成总时长（1-3）→ 换算为额外奖励（0-1）
            task.rewardMinutesSnapshot = clampExtra(Number(task.rewardMinutesSnapshot ?? 2) - 2)
          })
        await tx
          .table('taskTemplates')
          .toCollection()
          .modify((template) => {
            // 旧 rewardMinutes 为完成总时长（1-3）→ 换算为额外奖励（0-1）
            template.rewardMinutes = clampExtra(Number(template.rewardMinutes ?? 2) - 2)
          })
      })

    // v5（R28）：每日奖励上限 20 分钟，超出滚到次日 ——
    // DailyRecord 增加 carryoverFromPrev / carryoverToNext，旧数据补 0
    this.version(5)
      .stores({
        dailyRecords: '++id, [childId+date], date',
      })
      .upgrade(async (tx) => {
        await tx
          .table('dailyRecords')
          .toCollection()
          .modify((record) => {
            record.carryoverFromPrev = 0
            record.carryoverToNext = 0
          })
      })
  }
}

export const db = new StarRewardDB()
