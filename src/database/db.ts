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
export const DB_VERSION = 2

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
  }
}

export const db = new StarRewardDB()
