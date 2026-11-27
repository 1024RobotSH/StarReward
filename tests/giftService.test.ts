import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../src/database/db'
import {
  getActiveGift,
  GiftRedeemError,
  listRedemptions,
  migrateGiftTargetFromLocalStorage,
  redeemGift,
  setGiftTarget,
} from '../src/services/giftService'
import { getStarBalance, listTransactions, manualAdjustStars } from '../src/services/starService'

/**
 * 礼物系统集成测试（PRD 7.3 / 7.4 / R12 / 19.2）。
 */

const FIXED_NOW = '2026-11-01T00:00:00.000Z'

async function makeChild(): Promise<number> {
  const id = await db.childProfiles.add({
    name: '测试宝宝',
    avatar: '🦁',
    generatedThrough: '2026-11-26',
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  })
  return id as number
}

beforeEach(async () => {
  db.close()
  await db.delete()
  await db.open()
})

describe('礼物目标（R12）', () => {
  it('同时只保留一个活跃目标，新目标自动停用旧目标', async () => {
    const childId = await makeChild()
    await setGiftTarget(childId, { name: '积木玩具', emoji: '🎁', targetStars: 30 })
    await setGiftTarget(childId, { name: '恐龙拼图', emoji: '🧩', targetStars: 20 })
    const all = await db.giftSettings.where('childId').equals(childId).toArray()
    expect(all).toHaveLength(2)
    expect(all.filter((g) => g.active)).toHaveLength(1)
    const active = await getActiveGift(childId)
    expect(active?.name).toBe('恐龙拼图')
    expect(active?.targetStars).toBe(20)
  })

  it('设置新目标不影响星星余额（PRD 7.4）', async () => {
    const childId = await makeChild()
    await manualAdjustStars(childId, { amount: 5, reason: '测试' })
    await setGiftTarget(childId, { name: '礼物', emoji: '🎁', targetStars: 10 })
    expect(await getStarBalance(childId)).toBe(5)
  })
})

describe('礼物兑换（PRD 7.3）', () => {
  it('余额充足时兑换成功：记录 + 扣星流水 + 余额正确', async () => {
    const childId = await makeChild()
    await manualAdjustStars(childId, { amount: 3, reason: '测试' })
    const giftId = await setGiftTarget(childId, { name: '恐龙拼图', emoji: '🧩', targetStars: 2 })
    const redemption = await redeemGift(childId, giftId)
    expect(redemption.giftNameSnapshot).toBe('恐龙拼图')
    expect(redemption.starsSpent).toBe(2)
    expect(await getStarBalance(childId)).toBe(1)
    const txs = await listTransactions(childId)
    const spent = txs.find((t) => t.type === 'gift_spent')!
    expect(spent.amount).toBe(-2)
    expect(spent.redemptionId).toBe(redemption.id)
    // 重放后余额快照链一致（R5）
    expect(txs[0].balanceAfter).toBe(1)
    expect(await listRedemptions(childId)).toHaveLength(1)
  })

  it('余额不足禁止兑换，且不留下任何记录', async () => {
    const childId = await makeChild()
    const giftId = await setGiftTarget(childId, { name: '礼物', emoji: '🎁', targetStars: 5 })
    await expect(redeemGift(childId, giftId)).rejects.toThrow(GiftRedeemError)
    expect(await listRedemptions(childId)).toHaveLength(0)
    expect(await listTransactions(childId)).toHaveLength(0)
    expect(await getStarBalance(childId)).toBe(0)
  })

  it('快速重复兑换只执行一次（幂等保护）', async () => {
    const childId = await makeChild()
    await manualAdjustStars(childId, { amount: 3, reason: '测试' })
    const giftId = await setGiftTarget(childId, { name: '礼物', emoji: '🎁', targetStars: 2 })
    await redeemGift(childId, giftId)
    await expect(redeemGift(childId, giftId)).rejects.toThrow(GiftRedeemError)
    expect(await listRedemptions(childId)).toHaveLength(1)
    const spent = (await listTransactions(childId)).filter((t) => t.type === 'gift_spent')
    expect(spent).toHaveLength(1)
    expect(await getStarBalance(childId)).toBe(1)
  })
})

describe('引导期礼物目标迁移', () => {
  it('无活跃目标时从 localStorage 迁移', async () => {
    const store = new Map<string, string>()
    store.set('starReward.giftTarget', JSON.stringify({ name: '乐高积木', targetStars: 25 }))
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    })
    const childId = await makeChild()
    await migrateGiftTargetFromLocalStorage(childId)
    const active = await getActiveGift(childId)
    expect(active?.name).toBe('乐高积木')
    expect(active?.targetStars).toBe(25)
    vi.unstubAllGlobals()
  })

  it('已有活跃目标时不覆盖', async () => {
    const store = new Map<string, string>()
    store.set('starReward.giftTarget', JSON.stringify({ name: '其他礼物', targetStars: 99 }))
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    })
    const childId = await makeChild()
    await setGiftTarget(childId, { name: '现有礼物', emoji: '🎁', targetStars: 10 })
    await migrateGiftTargetFromLocalStorage(childId)
    const active = await getActiveGift(childId)
    expect(active?.name).toBe('现有礼物')
    vi.unstubAllGlobals()
  })
})
