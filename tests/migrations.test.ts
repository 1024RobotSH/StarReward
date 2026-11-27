import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../src/database/db'

/**
 * 数据库迁移测试（PRD 12.3）：
 * v1 数据升级到 v2（当天奖励字段）后数据完整保留，新字段补 0。
 */

const V1_STORES = {
  childProfiles: '++id, name',
  taskTemplates: '++id, childId, enabled',
  dailyRecords: '++id, [childId+date], date',
  dailyTasks: '++id, [childId+date], &[childId+date+sourceTemplateId], completed',
  dailySummaries: '++id, [childId+date], date',
  starTransactions: '++id, [childId+date], date, type, sourceDailyRecordId',
  giftSettings: '++id, childId, active',
  giftRedemptions: '++id, childId, giftId',
  dailyComments: '++id, [childId+date], date',
  operationLogs: '++id, [childId+date], action',
}

beforeEach(async () => {
  db.close()
  await db.delete()
})

describe('数据库迁移（PRD 12.3）', () => {
  it('v1 数据升级到 v2：数据完整保留，当天奖励字段补 0', async () => {
    // 1. 用 v1 schema 写入旧数据（模拟升级前的用户数据）
    const old = new Dexie('star-reward-house')
    old.version(1).stores(V1_STORES)
    await old.open()
    const recordId = (await old.table('dailyRecords').add({
      childId: 1,
      date: '2026-11-27',
      dayStatus: 'normal',
      note: '',
      createdAt: '2026-11-27T00:00:00.000Z',
      updatedAt: '2026-11-27T00:00:00.000Z',
      isBackfilled: false,
    })) as number
    await old.table('dailyTasks').add({
      childId: 1,
      dailyRecordId: recordId,
      date: '2026-11-27',
      name: '旧任务',
      category: '生活',
      emoji: '📚',
      baseRewardSnapshot: 2,
      extraRewardSnapshot: 0,
      completed: true,
      completedAt: '2026-11-27T10:00:00.000Z',
      source: 'temp',
      sourceTemplateId: null,
      createdAt: '2026-11-27T00:00:00.000Z',
      updatedAt: '2026-11-27T00:00:00.000Z',
      isBackfilled: false,
    })
    await old.table('starTransactions').add({
      childId: 1,
      date: '2026-11-27',
      type: 'daily_earned',
      amount: 1,
      balanceBefore: 0,
      balanceAfter: 1,
      sourceDailyRecordId: recordId,
      giftId: null,
      redemptionId: null,
      relatedTransactionId: null,
      note: '每日任务达标获星',
      createdAt: '2026-11-27T10:00:00.000Z',
    })
    old.close()

    // 2. 用应用数据库（v2）打开 → 触发迁移
    await db.open()

    // 3. 数据完整保留
    const record = await db.dailyRecords.get(recordId)
    expect(record?.date).toBe('2026-11-27')
    expect(record?.dayStatus).toBe('normal')
    expect(record?.dayBonusMinutes).toBe(0) // v2 新字段补 0（R17）
    const tasks = await db.dailyTasks.toArray()
    expect(tasks).toHaveLength(1)
    expect(tasks[0].name).toBe('旧任务')
    expect(tasks[0].status).toBe('done')
    // v3 迁移：旧基础+额外（2+0）换算为单一奖励值（R18）
    expect(tasks[0].rewardMinutesSnapshot).toBe(0) // 旧总时长 2 → 额外 0
    expect(tasks[0].completedExtraMinutes).toBe(0)
    const txs = await db.starTransactions.toArray()
    expect(txs).toHaveLength(1)
    expect(txs[0].balanceAfter).toBe(1)
  })

  it('v1 模板（基础 2 + 额外 2）迁移后奖励封顶为 3 分钟', async () => {
    const old = new Dexie('star-reward-house')
    old.version(1).stores(V1_STORES)
    await old.open()
    const templateId = (await old.table('taskTemplates').add({
      childId: 1,
      name: '旧模板',
      category: '生活',
      emoji: '📚',
      baseReward: 2,
      extraReward: 2,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      enabled: true,
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-01T00:00:00.000Z',
    })) as number
    old.close()

    await db.open()
    const template = await db.taskTemplates.get(templateId)
    expect(template?.name).toBe('旧模板')
    expect(template?.rewardMinutes).toBe(1) // 旧总时长 2+2=4→3→额外 1（R19）
  })
})
