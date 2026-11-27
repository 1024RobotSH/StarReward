import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../src/database/db'
import { recalculateDay } from '../src/services/rewardService'
import {
  confirmDailyStarRevocation,
  getStarBalance,
  listTransactions,
  manualAdjustStars,
  previewUndoImpact,
  replayBalances,
  syncDailyStar,
} from '../src/services/starService'
import { ensureTasksThrough, setTaskCompleted } from '../src/services/taskService'

/**
 * 星星账户集成测试（PRD 第十九章 19.2 + 决议 R5）。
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

async function makeTemplate(childId: number, overrides: Record<string, unknown> = {}): Promise<number> {
  const id = await db.taskTemplates.add({
    childId,
    name: '测试任务',
    category: '生活',
    emoji: '📚',
    rewardMinutes: 2,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    enabled: true,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
    ...overrides,
  })
  return id as number
}

/** 构造一个可获星的日期（3 个 2 分钟模板，全部完成 = 11 分钟） */
async function makeEarningDay(): Promise<{ childId: number; taskIds: number[] }> {
  const childId = await makeChild('2026-11-26')
  await makeTemplate(childId, { name: '任务A' })
  await makeTemplate(childId, { name: '任务B' })
  await makeTemplate(childId, { name: '任务C' })
  await ensureTasksThrough(childId, '2026-11-27')
  const tasks = await db.dailyTasks
    .where('[childId+date]')
    .equals([childId, '2026-11-27'])
    .toArray()
  for (const task of tasks) await setTaskCompleted(task.id!, true)
  return { childId, taskIds: tasks.map((t) => t.id!) }
}

beforeEach(async () => {
  db.close()
  await db.delete()
  await db.open()
})

describe('每日获星（PRD 7.2）', () => {
  it('完成第 3 项任务时创建获星流水，余额 +1', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId, { name: '任务A' })
    await makeTemplate(childId, { name: '任务B' })
    await makeTemplate(childId, { name: '任务C' })
    await ensureTasksThrough(childId, '2026-11-27')
    const tasks = await db.dailyTasks
      .where('[childId+date]')
      .equals([childId, '2026-11-27'])
      .toArray()
    // 完成前 2 项：9 分钟，不获星
    await setTaskCompleted(tasks[0].id!, true)
    await setTaskCompleted(tasks[1].id!, true)
    expect(await getStarBalance(childId)).toBe(0)
    // 完成第 3 项：11 分钟，获星
    const result = await setTaskCompleted(tasks[2].id!, true)
    expect(result?.state).toBe('earned')
    expect(await getStarBalance(childId)).toBe(1)
    const txs = await listTransactions(childId)
    expect(txs).toHaveLength(1)
    expect(txs[0].type).toBe('daily_earned')
    expect(txs[0].balanceBefore).toBe(0)
    expect(txs[0].balanceAfter).toBe(1)
  })

  it('同一天重复计算不重复获得星星（幂等）', async () => {
    const { childId } = await makeEarningDay()
    expect(await getStarBalance(childId)).toBe(1)
    await syncDailyStar(childId, '2026-11-27')
    await syncDailyStar(childId, '2026-11-27')
    expect(await getStarBalance(childId)).toBe(1)
    const earns = (await listTransactions(childId)).filter((t) => t.type === 'daily_earned')
    expect(earns).toHaveLength(1)
  })

  it('总奖励恰好 10 分钟不产生流水', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId, { name: '任务A' })
    await makeTemplate(childId, { name: '任务B' })
    await ensureTasksThrough(childId, '2026-11-27')
    const tasks = await db.dailyTasks
      .where('[childId+date]')
      .equals([childId, '2026-11-27'])
      .toArray()
    // 完成时分别确认 2 分与 3 分：2+3+5 = 10
    await setTaskCompleted(tasks[0].id!, true, 2)
    await setTaskCompleted(tasks[1].id!, true, 3)
    expect(await recalculateDay(childId, '2026-11-27')).toMatchObject({
      totalMinutes: 10,
      starEarned: 0,
    })
    expect(await getStarBalance(childId)).toBe(0)
    expect(await listTransactions(childId)).toHaveLength(0)
  })
})

describe('撤销反冲与修正（PRD 7.6 / 19.1）', () => {
  it('撤销后不满足条件：自动反冲，余额归零，流水完整', async () => {
    const { childId, taskIds } = await makeEarningDay()
    expect(await getStarBalance(childId)).toBe(1)
    const result = await setTaskCompleted(taskIds[0], false)
    expect(result?.state).toBe('revoked')
    expect(await getStarBalance(childId)).toBe(0)
    const txs = await listTransactions(childId)
    expect(txs).toHaveLength(2)
    const reversal = txs.find((t) => t.type === 'reversal')!
    const earn = txs.find((t) => t.type === 'daily_earned')!
    expect(reversal.relatedTransactionId).toBe(earn.id)
    expect(reversal.amount).toBe(-1)
  })

  it('反冲后重新完成：创建新获星流水，余额恢复', async () => {
    const { childId, taskIds } = await makeEarningDay()
    await setTaskCompleted(taskIds[0], false)
    expect(await getStarBalance(childId)).toBe(0)
    const result = await setTaskCompleted(taskIds[0], true)
    expect(result?.state).toBe('earned')
    expect(await getStarBalance(childId)).toBe(1)
    const txs = await listTransactions(childId)
    expect(txs).toHaveLength(3)
    // 只有一条活跃获星
    const earns = txs.filter((t) => t.type === 'daily_earned')
    const reversals = txs.filter((t) => t.type === 'reversal')
    expect(earns).toHaveLength(2)
    expect(reversals).toHaveLength(1)
  })

  it('星星已花掉时撤销需家长确认，不静默产生负余额', async () => {
    const { childId, taskIds } = await makeEarningDay()
    // 模拟星星已被花掉（余额 0）
    await db.starTransactions.add({
      childId,
      date: '2026-11-27',
      type: 'gift_spent',
      amount: -1,
      balanceBefore: 1,
      balanceAfter: 0,
      sourceDailyRecordId: null,
      giftId: null,
      redemptionId: null,
      relatedTransactionId: null,
      note: '测试花费',
      createdAt: '2026-11-27T12:00:00.000Z',
    })
    const result = await setTaskCompleted(taskIds[0], false)
    expect(result?.needsConfirmation).toBe(true)
    // 未确认前：获星仍活跃，余额仍为 0
    expect(await getStarBalance(childId)).toBe(0)
    await confirmDailyStarRevocation(childId, '2026-11-27')
    expect(await getStarBalance(childId)).toBe(-1)
    const txs = await listTransactions(childId)
    expect(txs.filter((t) => t.type === 'reversal')).toHaveLength(1)
  })
})

describe('余额与重放（R5）', () => {
  it('跨月不清零（PRD 7.4）', async () => {
    const childId = await makeChild()
    const now = '2026-12-02T08:00:00.000Z'
    await db.starTransactions.bulkAdd([
      { childId, date: '2026-10-31', type: 'daily_earned', amount: 1, balanceBefore: 0, balanceAfter: 0, sourceDailyRecordId: null, giftId: null, redemptionId: null, relatedTransactionId: null, note: '十月获星', createdAt: '2026-10-31T10:00:00.000Z' },
      { childId, date: '2026-12-01', type: 'daily_earned', amount: 1, balanceBefore: 0, balanceAfter: 0, sourceDailyRecordId: null, giftId: null, redemptionId: null, relatedTransactionId: null, note: '十二月获星', createdAt: now },
    ])
    await replayBalances(childId)
    expect(await getStarBalance(childId)).toBe(2)
    const txs = await listTransactions(childId)
    expect(txs[0].balanceAfter).toBe(2)
  })

  it('补录插入后全量重放，余额快照链一致', async () => {
    const childId = await makeChild()
    await db.starTransactions.bulkAdd([
      { childId, date: '2026-11-27', type: 'daily_earned', amount: 1, balanceBefore: 0, balanceAfter: 0, sourceDailyRecordId: null, giftId: null, redemptionId: null, relatedTransactionId: null, note: 'A', createdAt: '2026-11-27T10:00:00.000Z' },
      { childId, date: '2026-11-26', type: 'daily_earned', amount: 1, balanceBefore: 0, balanceAfter: 0, sourceDailyRecordId: null, giftId: null, redemptionId: null, relatedTransactionId: null, note: 'B(补录,后插入)', createdAt: '2026-11-28T10:00:00.000Z' },
      { childId, date: '2026-11-26', type: 'manual_add', amount: 2, balanceBefore: 0, balanceAfter: 0, sourceDailyRecordId: null, giftId: null, redemptionId: null, relatedTransactionId: null, note: 'C(同日补录)', createdAt: '2026-11-28T11:00:00.000Z' },
    ])
    await replayBalances(childId)
    const txs = (await listTransactions(childId)).reverse()
    // 按 (date, createdAt, id) 排序：B, C, A
    expect(txs.map((t) => t.note)).toEqual(['B(补录,后插入)', 'C(同日补录)', 'A'])
    expect(txs.map((t) => t.balanceBefore)).toEqual([0, 1, 3])
    expect(txs.map((t) => t.balanceAfter)).toEqual([1, 3, 4])
    expect(await getStarBalance(childId)).toBe(4)
  })
})

describe('人工调整（PRD 7.5）', () => {
  it('增加/扣减均生成流水并记录原因', async () => {
    const childId = await makeChild()
    await manualAdjustStars(childId, { amount: 3, reason: '生日补偿' })
    await manualAdjustStars(childId, { amount: -1, reason: '修正错误记录' })
    expect(await getStarBalance(childId)).toBe(2)
    const txs = await listTransactions(childId)
    expect(txs.filter((t) => t.type === 'manual_add')).toHaveLength(1)
    expect(txs.filter((t) => t.type === 'manual_deduct')).toHaveLength(1)
    expect(txs.every((t) => t.note.length > 0)).toBe(true)
  })
})

describe('撤销预览（撤销确认弹窗用）', () => {
  it('获星日的撤销会收回星星', async () => {
    const { childId, taskIds } = await makeEarningDay()
    const impact = await previewUndoImpact(taskIds[0])
    expect(impact.revokesStar).toBe(true)
    expect(impact.balanceAfterRevocation).toBe(0)
    expect(await getStarBalance(childId)).toBe(1)
  })

  it('未获星日的撤销不影响星星', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    const [task] = await db.dailyTasks
      .where('[childId+date]')
      .equals([childId, '2026-11-27'])
      .toArray()
    await setTaskCompleted(task.id!, true)
    const impact = await previewUndoImpact(task.id!)
    expect(impact.revokesStar).toBe(false)
  })
})
