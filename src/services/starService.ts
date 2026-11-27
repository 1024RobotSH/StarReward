import { db } from '../database/db'
import type { StarTransactionRow } from '../database/schema'
import { todayKey } from '../utils/dateKey'
import { summarizeTasks } from './rewardService'

/**
 * 星星服务（PRD 第七章 + 补充决议 R5）
 *
 * - 余额 = 全部流水 amount 之和，不使用单一余额字段（PRD 7.1）。
 * - 流水核心字段不可删除/修改；错误通过 reversal/correction 流水修正（PRD 7.6）。
 * - balanceBefore/balanceAfter 为派生字段：插入补录/反冲流水后，
 *   按 (date, createdAt, id) 全量重放重算（R5）。
 * - 每日获星唯一：每个日期最多一条活跃（未被反冲）的 daily_earned 流水（PRD 7.2）。
 */

export type DailyStarSyncResult = {
  state: 'none' | 'earned' | 'revoked'
  /** true 表示反冲将导致负余额，需家长确认后调用 confirmDailyStarRevocation */
  needsConfirmation?: boolean
}

export type UndoImpact = {
  revokesStar: boolean
  balanceAfterRevocation: number
}

const txOrder = (a: StarTransactionRow, b: StarTransactionRow) =>
  a.date.localeCompare(b.date) ||
  a.createdAt.localeCompare(b.createdAt) ||
  (a.id ?? 0) - (b.id ?? 0)

/** 余额 = 全部流水之和（权威计算，R5） */
export async function getStarBalance(childId: number): Promise<number> {
  const txs = await db.starTransactions.where('childId').equals(childId).toArray()
  return txs.reduce((sum, tx) => sum + tx.amount, 0)
}

/** 流水列表（最新在前，展示用） */
export async function listTransactions(childId: number): Promise<StarTransactionRow[]> {
  const txs = await db.starTransactions.where('childId').equals(childId).toArray()
  return [...txs].sort(txOrder).reverse()
}

/** 某月兑换星星总数（gift_spent 为正数返回） */
export async function getSpentInMonth(childId: number, monthKey: string): Promise<number> {
  const txs = await db.starTransactions.where('childId').equals(childId).toArray()
  return txs
    .filter((tx) => tx.type === 'gift_spent' && tx.date.startsWith(monthKey))
    .reduce((sum, tx) => sum - tx.amount, 0)
}

/**
 * 在事务区域内写入一条流水（余额快照为占位值，由 replayBalancesWithin 重算）。
 * 仅限服务层在事务内调用。
 */
export async function addTransactionWithin(
  childId: number,
  date: string,
  fields: {
    type: StarTransactionRow['type']
    amount: number
    sourceDailyRecordId: number | null
    giftId: number | null
    redemptionId: number | null
    relatedTransactionId: number | null
    note: string
  },
): Promise<number> {
  const id = (await db.starTransactions.add({
    childId,
    date,
    type: fields.type,
    amount: fields.amount,
    balanceBefore: 0,
    balanceAfter: 0,
    sourceDailyRecordId: fields.sourceDailyRecordId,
    giftId: fields.giftId,
    redemptionId: fields.redemptionId,
    relatedTransactionId: fields.relatedTransactionId,
    note: fields.note,
    createdAt: new Date().toISOString(),
  }))!
  return id
}

/**
 * 事务区域内：按 (date, createdAt, id) 全量重放，重算所有流水的余额快照（R5）。
 * 仅限服务层在事务内调用。
 */
export async function replayBalancesWithin(childId: number): Promise<void> {
  const txs = await db.starTransactions.where('childId').equals(childId).toArray()
  const sorted = [...txs].sort(txOrder)
  let balance = 0
  for (const tx of sorted) {
    const before = balance
    balance += tx.amount
    if (tx.balanceBefore !== before || tx.balanceAfter !== balance) {
      await db.starTransactions.update(tx.id!, { balanceBefore: before, balanceAfter: balance })
    }
  }
}

/** 独立事务执行余额重放（对账/修复用） */
export async function replayBalances(childId: number): Promise<void> {
  await db.transaction('rw', db.starTransactions, () => replayBalancesWithin(childId))
}

/** 查找某天活跃（未被反冲）的获星流水 */
async function findActiveEarn(
  childId: number,
  date: string,
): Promise<StarTransactionRow | undefined> {
  const record = await db.dailyRecords.where('[childId+date]').equals([childId, date]).first()
  if (!record) return undefined
  const txs = await db.starTransactions.where('sourceDailyRecordId').equals(record.id!).toArray()
  return txs.find(
    (tx) =>
      tx.type === 'daily_earned' &&
      !txs.some((r) => r.type === 'reversal' && r.relatedTransactionId === tx.id),
  )
}

/**
 * 同步某天的获星流水与汇总状态（幂等）：
 * - 达标且无活跃获星 → 创建 daily_earned。
 * - 不达标且有活跃获星 → 余额充足则自动反冲；余额不足返回 needsConfirmation，
 *   由家长确认后调用 confirmDailyStarRevocation（PRD 7.6，不静默产生负余额）。
 */
export async function syncDailyStar(childId: number, date: string): Promise<DailyStarSyncResult> {
  const summary = await db.dailySummaries.where('[childId+date]').equals([childId, date]).first()
  if (!summary) return { state: 'none' }
  const qualifies = summary.starEarned === 1
  return db.transaction('rw', db.starTransactions, db.dailyRecords, async () => {
    const record = await db.dailyRecords.where('[childId+date]').equals([childId, date]).first()
    if (!record) return { state: 'none' as const }
    const earn = await findActiveEarn(childId, date)
    if (qualifies && !earn) {
      await addTransactionWithin(childId, date, {
        type: 'daily_earned',
        amount: 1,
        sourceDailyRecordId: record.id!,
        giftId: null,
        redemptionId: null,
        relatedTransactionId: null,
        note: '每日任务达标获星',
      })
      await replayBalancesWithin(childId)
      return { state: 'earned' as const }
    }
    if (!qualifies && earn) {
      const balance = await getStarBalance(childId)
      if (balance < 1) {
        return { state: 'none' as const, needsConfirmation: true }
      }
      await addTransactionWithin(childId, date, {
        type: 'reversal',
        amount: -1,
        sourceDailyRecordId: record.id!,
        giftId: null,
        redemptionId: null,
        relatedTransactionId: earn.id!,
        note: '任务撤销，当日不再满足获星条件',
      })
      await replayBalancesWithin(childId)
      return { state: 'revoked' as const }
    }
    return { state: 'none' as const }
  })
}

/** 家长确认后的获星反冲（允许产生负余额，PRD 7.6） */
export async function confirmDailyStarRevocation(childId: number, date: string): Promise<void> {
  await db.transaction('rw', db.starTransactions, db.dailyRecords, async () => {
    const record = await db.dailyRecords.where('[childId+date]').equals([childId, date]).first()
    if (!record) return
    const txs = await db.starTransactions.where('sourceDailyRecordId').equals(record.id!).toArray()
    const earn = txs.find(
      (tx) =>
        tx.type === 'daily_earned' &&
        !txs.some((r) => r.type === 'reversal' && r.relatedTransactionId === tx.id),
    )
    if (!earn) return
    await addTransactionWithin(childId, date, {
      type: 'reversal',
      amount: -1,
      sourceDailyRecordId: record.id!,
      giftId: null,
      redemptionId: null,
      relatedTransactionId: earn.id!,
      note: '家长确认修正：当日不再满足获星条件',
    })
    await replayBalancesWithin(childId)
  })
}

/** 预览撤销某任务对星星的影响（撤销确认弹窗使用） */
export async function previewUndoImpact(taskId: number): Promise<UndoImpact> {
  const task = await db.dailyTasks.get(taskId)
  if (!task || task.status !== 'done') return { revokesStar: false, balanceAfterRevocation: 0 }
  const dayTasks = await db.dailyTasks
    .where('[childId+date]')
    .equals([task.childId, task.date])
    .toArray()
  const record = await db.dailyRecords
    .where('[childId+date]')
    .equals([task.childId, task.date])
    .first()
  const simulated = summarizeTasks(
    dayTasks.map((t) => (t.id === taskId ? { ...t, status: 'pending' as const } : t)),
    record?.dayBonusMinutes ?? 0,
  )
  const earn = await findActiveEarn(task.childId, task.date)
  const revokesStar = earn !== undefined && simulated.starEarned === 0
  const balance = await getStarBalance(task.childId)
  return { revokesStar, balanceAfterRevocation: revokesStar ? balance - 1 : balance }
}

/** 人工调整星星（PRD 7.5）：必须写入流水并记录原因 */
export async function manualAdjustStars(
  childId: number,
  input: { amount: number; reason: string },
): Promise<void> {
  if (input.amount === 0) return
  await db.transaction('rw', db.starTransactions, db.operationLogs, async () => {
    await addTransactionWithin(childId, todayKey(), {
      type: input.amount > 0 ? 'manual_add' : 'manual_deduct',
      amount: input.amount,
      sourceDailyRecordId: null,
      giftId: null,
      redemptionId: null,
      relatedTransactionId: null,
      note: input.reason || (input.amount > 0 ? '人工增加' : '人工扣减'),
    })
    await replayBalancesWithin(childId)
    await db.operationLogs.add({
      childId,
      date: todayKey(),
      action: 'star_manual_adjust',
      entityType: 'StarTransaction',
      entityId: null,
      before: '{}',
      after: JSON.stringify(input),
      createdAt: new Date().toISOString(),
    })
  })
}
