import { db } from '../database/db'
import type { GiftRedemptionRow, GiftSettingRow } from '../database/schema'
import { todayKey } from '../utils/dateKey'
import { replayBalancesWithin } from './starService'

/**
 * 礼物服务（PRD 7.3 / 7.4 / R12）
 *
 * - V1.0 同时只允许一个活跃礼物目标；新目标自动停用旧目标（R12）。
 * - 兑换与星星扣减在同一个数据库事务中完成（PRD 7.3）。
 * - 快速重复点击兑换：第二次调用时余额已不足，事务抛错，不会重复扣星。
 */

export class GiftRedeemError extends Error {}

export async function getActiveGift(childId: number): Promise<GiftSettingRow | undefined> {
  const gifts = await db.giftSettings.where('childId').equals(childId).toArray()
  return gifts.find((g) => g.active)
}

export type GiftTargetInput = {
  name: string
  /** 存储在 image 字段（V1.0 以 Emoji 表示礼物图标） */
  emoji: string
  targetStars: number
  description?: string
}

/** 设置礼物目标（R12：停用旧目标，不影响星星余额） */
export async function setGiftTarget(childId: number, input: GiftTargetInput): Promise<number> {
  return db.transaction('rw', db.giftSettings, db.operationLogs, async () => {
    const active = await getActiveGift(childId)
    if (active) {
      await db.giftSettings.update(active.id!, {
        active: false,
        updatedAt: new Date().toISOString(),
      })
    }
    const now = new Date().toISOString()
    const id = (await db.giftSettings.add({
      childId,
      name: input.name,
      description: input.description ?? '',
      image: input.emoji,
      targetStars: input.targetStars,
      active: true,
      createdAt: now,
      updatedAt: now,
    }))!
    await db.operationLogs.add({
      childId,
      date: todayKey(),
      action: 'gift_target_set',
      entityType: 'GiftSetting',
      entityId: id,
      before: JSON.stringify(active ?? null),
      after: JSON.stringify(input),
      createdAt: now,
    })
    return id
  })
}

/** 迁移引导期礼物目标（localStorage → DB），仅在无活跃目标时执行 */
export async function migrateGiftTargetFromLocalStorage(childId: number): Promise<void> {
  const active = await getActiveGift(childId)
  if (active) return
  try {
    const storage = globalThis.localStorage
    if (!storage) return
    const raw = storage.getItem('starReward.giftTarget')
    if (!raw) return
    const parsed = JSON.parse(raw) as { name?: unknown; targetStars?: unknown }
    const name =
      typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : '积木玩具'
    const targetStars =
      typeof parsed.targetStars === 'number' && parsed.targetStars > 0
        ? Math.min(999, Math.round(parsed.targetStars))
        : 30
    await setGiftTarget(childId, { name, emoji: '🎁', targetStars })
  } catch {
    // 解析失败时忽略
  }
}

/**
 * 兑换礼物（PRD 7.3）：
 * 余额检查 → 创建兑换记录 → 扣星流水 → 重放余额，全部在单个事务中完成。
 */
export async function redeemGift(
  childId: number,
  giftId: number,
  note = '',
): Promise<GiftRedemptionRow> {
  return db.transaction(
    'rw',
    db.giftSettings,
    db.giftRedemptions,
    db.starTransactions,
    db.operationLogs,
    async () => {
      const gift = await db.giftSettings.get(giftId)
      if (!gift || gift.childId !== childId || !gift.active) {
        throw new GiftRedeemError('礼物目标不存在或已停用')
      }
      const txs = await db.starTransactions.where('childId').equals(childId).toArray()
      const balance = txs.reduce((sum, tx) => sum + tx.amount, 0)
      if (balance < gift.targetStars) {
        throw new GiftRedeemError(`星星不足：当前 ${balance} 颗，需要 ${gift.targetStars} 颗`)
      }
      const now = new Date().toISOString()
      const redemptionId = (await db.giftRedemptions.add({
        childId,
        giftId: gift.id!,
        giftNameSnapshot: gift.name,
        starsSpent: gift.targetStars,
        redeemedAt: now,
        status: 'confirmed',
        note,
        createdAt: now,
      }))!
      await db.starTransactions.add({
        childId,
        date: todayKey(),
        type: 'gift_spent',
        amount: -gift.targetStars,
        balanceBefore: 0,
        balanceAfter: 0,
        sourceDailyRecordId: null,
        giftId: gift.id!,
        redemptionId,
        relatedTransactionId: null,
        note: `兑换·${gift.name}`,
        createdAt: now,
      })
      await replayBalancesWithin(childId)
      await db.operationLogs.add({
        childId,
        date: todayKey(),
        action: 'gift_redeem',
        entityType: 'GiftRedemption',
        entityId: redemptionId,
        before: '{}',
        after: JSON.stringify({ giftName: gift.name, starsSpent: gift.targetStars }),
        createdAt: now,
      })
      return (await db.giftRedemptions.get(redemptionId))!
    },
  )
}

/** 兑换历史（最新在前） */
export async function listRedemptions(childId: number): Promise<GiftRedemptionRow[]> {
  const rows = await db.giftRedemptions.where('childId').equals(childId).toArray()
  return rows.sort((a, b) => b.redeemedAt.localeCompare(a.redeemedAt))
}
