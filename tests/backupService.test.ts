import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, DB_VERSION } from '../src/database/db'
import {
  buildDailyTasksCsv,
  exportBackup,
  restoreBackup,
  validateBackup,
  type BackupPayload,
} from '../src/services/backupService'
import { getStarBalance, manualAdjustStars } from '../src/services/starService'
import { ensureTasksThrough, setTaskStatus } from '../src/services/taskService'
import { setGiftTarget, redeemGift } from '../src/services/giftService'
import { setParentComment } from '../src/services/commentService'

/**
 * 备份/恢复/CSV 服务测试（PRD 第十三章 + R7/R10）。
 */

const FIXED_NOW = '2026-11-01T00:00:00.000Z'

async function makeChild(generatedThrough = '2026-11-24'): Promise<number> {
  const id = await db.childProfiles.add({
    name: '测试宝宝',
    avatar: '🦁',
    generatedThrough,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  })
  return id as number
}

async function makeTemplate(childId: number, name = '测试任务'): Promise<number> {
  const id = await db.taskTemplates.add({
    childId,
    name,
    category: '生活',
    emoji: '📚',
    rewardMinutes: 0,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    enabled: true,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  })
  return id as number
}

/** 播种一套完整数据：档案、模板、任务、获星、礼物兑换、点评、日志 */
async function seedFullData(): Promise<number> {
  const childId = await makeChild('2026-11-26')
  await makeTemplate(childId, '任务A')
  await makeTemplate(childId, '任务B')
  await makeTemplate(childId, '任务C')
  await ensureTasksThrough(childId, '2026-11-27')
  const tasks = await db.dailyTasks
    .where('[childId+date]')
    .equals([childId, '2026-11-27'])
    .toArray()
  for (const task of tasks) await setTaskStatus(task.id!, 'done')
  expect(await getStarBalance(childId)).toBe(1)
  await setParentComment(childId, '2026-11-27', '宝贝真棒')
  await manualAdjustStars(childId, { amount: 2, reason: '测试调整' })
  const giftId = await setGiftTarget(childId, { name: '积木玩具', emoji: '🎁', targetStars: 2 })
  await redeemGift(childId, giftId)
  return childId
}

beforeEach(async () => {
  db.close()
  await db.delete()
  await db.open()
})

describe('JSON 完整备份（PRD 13.1）', () => {
  it('包含全部数据表与版本信息', async () => {
    const childId = await seedFullData()
    const payload = await exportBackup()
    expect(payload.format).toBe('star-reward-backup')
    expect(payload.version).toBe(1)
    expect(payload.dbVersion).toBe(DB_VERSION)
    expect(payload.exportedAt).toBeTruthy()
    expect(payload.data.childProfiles).toHaveLength(1)
    expect(payload.data.taskTemplates).toHaveLength(3)
    expect(payload.data.dailyTasks.length).toBeGreaterThan(0)
    expect(payload.data.starTransactions.length).toBeGreaterThan(0)
    expect(payload.data.giftRedemptions).toHaveLength(1)
    expect(payload.data.dailyComments).toHaveLength(1)
    expect(payload.data.operationLogs.length).toBeGreaterThan(0)
    expect(await getStarBalance(childId)).toBe(1)
  })
})

describe('数据校验（PRD 13.2）', () => {
  it('格式错误拒绝', () => {
    const result = validateBackup({ hello: 'world' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.join()).toContain('格式')
  })

  it('版本不支持拒绝', async () => {
    const payload = await exportBackup()
    const bad = { ...payload, version: 99 }
    const result = validateBackup(bad)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.join()).toContain('版本')
  })

  it('关联关系断裂拒绝（任务引用的每日记录不存在）', async () => {
    await seedFullData()
    const payload = await exportBackup()
    payload.data.dailyTasks[0].dailyRecordId = 999999
    const result = validateBackup(payload)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.join()).toContain('每日记录')
  })

  it('合法备份通过校验', async () => {
    await seedFullData()
    const payload = await exportBackup()
    expect(validateBackup(payload).ok).toBe(true)
  })
})

describe('整体替换恢复（R7）', () => {
  it('导出 → 清库 → 恢复后数据一致，派生数据重算', async () => {
    const childId = await seedFullData()
    const payload = await exportBackup()

    // 模拟数据被破坏/清空
    await db.transaction('rw', db.dailyTasks, db.dailySummaries, db.starTransactions, async () => {
      await db.dailyTasks.clear()
      await db.dailySummaries.clear()
      await db.starTransactions.clear()
    })

    await restoreBackup(payload)

    // 全表数据一致
    expect(await db.childProfiles.count()).toBe(payload.data.childProfiles.length)
    expect(await db.taskTemplates.count()).toBe(payload.data.taskTemplates.length)
    expect(await db.dailyRecords.count()).toBe(payload.data.dailyRecords.length)
    expect(await db.dailyTasks.count()).toBe(payload.data.dailyTasks.length)
    expect(await db.starTransactions.count()).toBe(payload.data.starTransactions.length)
    expect(await db.giftRedemptions.count()).toBe(payload.data.giftRedemptions.length)
    expect(await db.dailyComments.count()).toBe(payload.data.dailyComments.length)

    // 派生数据重算：余额一致、汇总存在、余额快照链一致（R5）
    expect(await getStarBalance(childId)).toBe(1)
    const summary = await db.dailySummaries
      .where('[childId+date]')
      .equals([childId, '2026-11-27'])
      .first()
    expect(summary?.totalMinutes).toBe(11)
    const txs = await db.starTransactions.where('childId').equals(childId).toArray()
    const sorted = [...txs].sort((a, b) =>
      a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt),
    )
    let balance = 0
    for (const tx of sorted) {
      expect(tx.balanceBefore).toBe(balance)
      balance += tx.amount
      expect(tx.balanceAfter).toBe(balance)
    }
    expect(balance).toBe(1)
  })

  it('校验失败时拒绝恢复，原数据不受影响', async () => {
    const childId = await seedFullData()
    const bad = (await exportBackup()) as BackupPayload
    bad.format = 'broken'
    await expect(restoreBackup(bad)).rejects.toThrow('校验失败')
    expect(await db.dailyTasks.count()).toBeGreaterThan(0)
    expect(await getStarBalance(childId)).toBe(1)
  })
})

describe('CSV 导出（R10）', () => {
  it('v1 备份（无当天奖励字段）恢复后补 0（R17 兼容）', async () => {
    await seedFullData()
    const payload = await exportBackup()
    // 模拟 v1 备份：删除当天奖励字段
    payload.data.dailyRecords = payload.data.dailyRecords.map((record) => {
      const copy: Record<string, unknown> = { ...record }
      delete copy.dayBonusMinutes
      return copy as unknown as (typeof payload.data.dailyRecords)[number]
    })
    await restoreBackup(payload)
    const records = await db.dailyRecords.toArray()
    expect(records.length).toBeGreaterThan(0)
    expect(records.every((r) => r.dayBonusMinutes === 0)).toBe(true)
  })

  it('每日奖励汇总 CSV 区分多任务奖励与当天奖励', async () => {
    const childId = await makeChild()
    await db.dailyRecords.add({
      childId,
      date: '2026-11-27',
      dayStatus: 'normal',
      dayBonusMinutes: 5,
      carryoverFromPrev: 0,
      carryoverToNext: 0,
      note: '',
      createdAt: FIXED_NOW,
      updatedAt: FIXED_NOW,
      isBackfilled: false,
    })
    await db.dailySummaries.add({
      childId,
      date: '2026-11-27',
      taskCount: 3,
      completedCount: 3,
      taskMinutes: 6,
      bonusMinutes: 10,
      totalMinutes: 16,
      starEarned: 1,
      updatedAt: FIXED_NOW,
    })
    const { buildDailySummaryCsv } = await import('../src/services/backupService')
    const csv = await buildDailySummaryCsv()
    expect(csv).toContain('当天奖励分钟')
    expect(csv).toContain('多任务额外奖励分钟')
  })

  it('UTF-8 带 BOM，字段含逗号时正确转义', async () => {
    const childId = await makeChild()
    await db.dailyTasks.add({
      childId,
      dailyRecordId: 1,
      date: '2026-11-27',
      name: '任务, 特殊',
      category: '生活',
      emoji: '✨',
      rewardMinutesSnapshot: 2,
      status: 'done',
      completedExtraMinutes: 2,
      completedAt: '2026-11-27T10:00:00.000Z',
      source: 'temp',
      sourceTemplateId: null,
      createdAt: FIXED_NOW,
      updatedAt: FIXED_NOW,
      isBackfilled: true,
    })
    const csv = await buildDailyTasksCsv()
    expect(csv.charCodeAt(0)).toBe(0xfeff) // BOM
    expect(csv).toContain('"任务, 特殊"')
    expect(csv).toContain('日期,任务名称')
    expect(csv).toContain('是') // 是否完成/是否补录
  })
})
