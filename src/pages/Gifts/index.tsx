import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Card } from '../../components/common/Card'
import { PinGateSheet } from '../../components/parent/PinGateSheet'
import { ProgressBar } from '../../components/common/ProgressBar'
import { Sheet } from '../../components/common/Sheet'
import { StarAdjustSheet } from '../../components/star/StarAdjustSheet'
import { db } from '../../database/db'
import { usePinGate } from '../../hooks/usePinGate'
import { listActiveGifts, listRedemptions, redeemGift } from '../../services/giftService'
import type { GiftSettingRow } from '../../database/schema'
import { isPinGateActive, unlockParentSession, verifyPin } from '../../services/pinService'
import { getStarBalance, listTransactions } from '../../services/starService'

/**
 * 礼物页（PRD 3.2）：星星余额、礼物目标、兑换、历史兑换、星星流水。
 * 余额由流水推导（PRD 7.1），兑换与扣星在同一事务中完成（PRD 7.3）。
 * 布局依据 UI 设计稿 04：渐变余额卡、里程碑进度、流水余额变化。
 */

const TX_EMOJI: Record<string, string> = {
  daily_earned: '⭐',
  gift_spent: '🎁',
  manual_add: '➕',
  manual_deduct: '➖',
  reversal: '↩️',
  correction: '✏️',
}

export function Gifts() {
  const child = useLiveQuery(() => db.childProfiles.toCollection().first(), [])
  const balance = useLiveQuery(() => (child ? getStarBalance(child.id!) : undefined), [child?.id])
  const gifts = useLiveQuery(
    () => (child ? listActiveGifts(child.id!) : undefined),
    [child?.id],
  )
  const redemptions = useLiveQuery(
    () => (child ? listRedemptions(child.id!) : undefined),
    [child?.id],
  )
  const transactions = useLiveQuery(
    () => (child ? listTransactions(child.id!) : undefined),
    [child?.id],
  )

  const [redeemSheetOpen, setRedeemSheetOpen] = useState(false)
  const [selectedGift, setSelectedGift] = useState<GiftSettingRow | null>(null)
  const [redeemError, setRedeemError] = useState('')
  const [needsPin, setNeedsPin] = useState(false)
  const [redeemPin, setRedeemPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [celebrated, setCelebrated] = useState<{ name: string; emoji: string } | null>(null)
  const [adjustSheetOpen, setAdjustSheetOpen] = useState(false)
  const { gateOpen: pinGateOpen, closeGate: closePinGate, requireParent, runPendingOp } = usePinGate()

  const loading =
    !child ||
    balance === undefined ||
    gifts === undefined ||
    redemptions === undefined ||
    transactions === undefined
  const canRedeemSelected =
    selectedGift !== null && balance !== undefined && balance >= selectedGift.targetStars

  /** 累计获得 / 已兑换（由流水推导） */
  const totalEarned = (transactions ?? []).reduce((sum, tx) => sum + Math.max(0, tx.amount), 0)
  const totalSpent = (transactions ?? []).reduce((sum, tx) => sum - Math.min(0, tx.amount), 0)

  const openRedeemSheet = (gift: GiftSettingRow) => {
    setSelectedGift(gift)
    setRedeemError('')
    setRedeemPin('')
    setNeedsPin(isPinGateActive())
    setRedeemSheetOpen(true)
  }

  const handleRedeem = async () => {
    if (!child || !selectedGift || busy) return
    const target = selectedGift
    setBusy(true)
    setRedeemError('')
    try {
      const redemption = await redeemGift(child.id!, target.id!)
      setRedeemSheetOpen(false)
      setSelectedGift(null)
      setCelebrated({ name: redemption.giftNameSnapshot, emoji: target.image || '🎁' })
      window.setTimeout(() => setCelebrated(null), 3000)
    } catch (error) {
      setRedeemError(error instanceof Error ? error.message : '兑换失败')
    } finally {
      setBusy(false)
    }
  }

  /** 兑换确认：家长 PIN 验证（PRD 7.3 / 14.2）后执行 */
  const submitRedeem = async () => {
    if (needsPin) {
      const ok = await verifyPin(redeemPin)
      if (!ok) {
        setRedeemError('PIN 不正确，请重试')
        setRedeemPin('')
        return
      }
      unlockParentSession()
    }
    await handleRedeem()
  }

  if (loading) {
    return (
      <div className="px-5 pt-8 pb-32">
        <header className="mb-4">
          <h1 className="text-2xl font-bold">我的礼物</h1>
        </header>
        <Card>
          <p className="text-sm text-cocoa/50">加载中…</p>
        </Card>
      </div>
    )
  }

  return (
    <div className="px-5 pt-8 pb-32">
      <header className="mb-4">
        <h1 className="text-2xl font-bold">我的礼物</h1>
        <p className="mt-0.5 text-xs text-muted">攒星星，实现小愿望</p>
      </header>

      {/* 星星账户 Hero（余额由流水推导） */}
      <div className="relative overflow-hidden rounded-[26px] border border-[#F8CF84] bg-gradient-to-br from-[#FFE59A] via-[#FFC95D] to-[#FFB26B] p-5 shadow-[0_12px_26px_rgba(230,165,55,0.22)]">
        <div className="absolute -top-16 -right-16 h-44 w-44 rounded-full bg-white/20" />
        <p className="text-xs font-bold text-[#7A591C]">当前星星余额</p>
        <p className="mt-1 leading-[1] font-black text-[#5B3E12] [text-shadow:0_2px_0_rgba(255,255,255,0.45),0_3px_10px_rgba(180,120,20,0.18)]">
          <span className="text-[64px]">{balance}</span>
          <span className="ml-1 align-middle text-[20px] font-black text-[#7A591C]">颗</span>
        </p>
        <p className="mt-1 text-[11px] text-[#7A591C]">
          累计获得 {totalEarned} · 已兑换 {totalSpent} · 跨月保留
        </p>
        <span className="absolute top-6 right-6 text-[52px] drop-shadow-[0_5px_5px_rgba(170,110,20,0.2)]">
          🌟
        </span>
        <button
          type="button"
          onClick={() => requireParent(() => setAdjustSheetOpen(true))}
          className="absolute right-3.5 bottom-3.5 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-bold text-[#8A6412]"
        >
          🔒 人工调整
        </button>
      </div>

      {/* 目标礼物池（多个目标，按所需星星升序） */}
      <Card className="mt-4">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[15px] font-bold">目标礼物池</p>
          <span className="text-[11px] text-muted">{gifts.length} 个目标 · 家长可添加</span>
        </div>
        {gifts.length === 0 ? (
          <p className="text-sm text-cocoa/60">
            还没有设置礼物目标，请在「我的」→「目标礼物」中配置。
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {gifts.map((item) => {
              const affordable = balance >= item.targetStars
              const diff = item.targetStars - balance
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl p-3 shadow-sm ${affordable ? 'bg-sun-soft/70' : 'bg-white/70'}`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{item.image || '🎁'}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-bold">{item.name}</span>
                    <span
                      className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                        affordable
                          ? 'bg-[#E3F5EA] text-[#3E9B72]'
                          : 'bg-softpink text-[#B95C42]'
                      }`}
                    >
                      {affordable ? '可兑换' : `还差 ${diff} 颗`}
                    </span>
                  </div>
                  <div className="mt-2">
                    <ProgressBar value={Math.min(balance, item.targetStars)} max={item.targetStars} />
                  </div>
                  <div className="mt-1 flex justify-between text-[10px] text-muted">
                    <span>目标 {item.targetStars} 颗</span>
                    <span>当前 {balance} 颗</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openRedeemSheet(item)}
                    disabled={busy || !affordable}
                    className={`mt-2.5 w-full rounded-full py-2.5 text-sm font-extrabold ${
                      affordable
                        ? 'bg-sun text-[#5B3E12] shadow-[0_3px_0_#E3A52E]'
                        : 'bg-[#EFE7DC] text-[#A99B8A]'
                    }`}
                  >
                    {affordable ? `🌟 用 ${item.targetStars} 颗兑换` : `🔒 还差 ${diff} 颗，暂不能兑换`}
                  </button>
                </div>
              )
            })}
            <p className="mt-1 text-center text-[11px] text-muted">
              兑换后目标自动停用，剩余星星自动保留
            </p>
          </div>
        )}
      </Card>

      {/* 历史兑换 */}
      <Card className="mt-4">
        <div className="mb-1.5 flex items-center justify-between">
          <p className="text-[15px] font-bold">历史兑换</p>
          <span className="text-[11px] text-muted">{redemptions.length} 条记录</span>
        </div>
        {redemptions.length === 0 && (
          <div className="flex items-center gap-2.5 py-1">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FBF6ED] text-xl">
              🎁
            </span>
            <span className="text-xs text-muted">还没有兑换记录，继续加油！💪</span>
          </div>
        )}
        {redemptions.map((item) => (
          <div
            key={item.id}
            className="flex items-center gap-3 border-t border-line py-2 first:border-t-0"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sun-soft text-lg">
              🎁
            </span>
            <span className="flex-1">
              <span className="block text-[13px] font-bold">{item.giftNameSnapshot}</span>
              <span className="block text-[10px] text-muted">{item.redeemedAt.slice(0, 10)}</span>
            </span>
            <span className="text-sm font-extrabold">-{item.starsSpent}颗</span>
          </div>
        ))}
      </Card>

      {/* 星星流水（显示余额变化） */}
      <Card className="mt-4">
        <div className="mb-1.5 flex items-center justify-between">
          <p className="text-[15px] font-bold">星星流水</p>
          <span className="text-[11px] text-muted">最近记录</span>
        </div>
        {transactions.length === 0 && (
          <p className="py-1 text-xs text-muted">暂无流水记录。</p>
        )}
        {transactions.map((tx) => (
          <div
            key={tx.id}
            className="flex items-center gap-2.5 border-t border-line py-2 first:border-t-0"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sun-soft text-lg">
              {TX_EMOJI[tx.type] ?? '⭐'}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-bold">{tx.note}</span>
              <span className="block text-[10px] text-muted">
                {tx.date} · 余额 {tx.balanceBefore} → {tx.balanceAfter}
              </span>
            </span>
            <span
              className={`shrink-0 text-sm font-extrabold ${tx.amount > 0 ? 'text-[#3E9B72]' : 'text-cocoa/60'}`}
            >
              {tx.amount > 0 ? '+' : ''}
              {tx.amount}颗
            </span>
          </div>
        ))}
      </Card>

      <p className="mt-2.5 text-center text-[11px] text-muted">
        每天总奖励超过 10 分钟，可得 1 颗星星
      </p>

      {/* 兑换确认面板 */}
      <Sheet open={redeemSheetOpen} title="申请兑换礼物" onClose={() => setRedeemSheetOpen(false)}>
        {!selectedGift ? (
          <p className="text-sm">还没有选择礼物目标，请返回目标列表重新选择。</p>
        ) : canRedeemSelected ? (
          <>
            <p className="text-sm">
              确定用 <span className="font-bold">{selectedGift.targetStars}颗</span> 星星兑换「
              {selectedGift.name}」吗？
            </p>
            {needsPin ? (
              <>
                <p className="mt-2 text-sm">兑换需要家长确认，请输入家长 PIN。</p>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={redeemPin}
                  onChange={(e) => setRedeemPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="4 位数字"
                  className="mt-2 w-full rounded-2xl border border-line bg-white px-4 py-3 text-center text-2xl tracking-[0.5em] text-cocoa shadow-sm outline-none placeholder:text-base placeholder:tracking-normal placeholder:text-cocoa/30"
                />
              </>
            ) : (
              <p className="mt-2 text-sm">兑换后星星将被扣除（家长确认）。</p>
            )}
            {redeemError && <p className="mt-2 text-sm text-rose-600">{redeemError}</p>}
            <button
              type="button"
              onClick={() => void submitRedeem()}
              disabled={busy}
              className="mt-4 w-full rounded-full bg-sun py-3 font-bold text-[#5B3E12] shadow-[0_3px_0_#E3A52E] disabled:opacity-60"
            >
              {busy ? '兑换中…' : '确认兑换'}
            </button>
          </>
        ) : (
          <>
            <p className="text-sm">
              还差 <span className="font-bold">{selectedGift.targetStars - balance}颗</span> 星星才能兑换「
              {selectedGift.name}」，继续加油哦！💪
            </p>
            <p className="mt-2 text-sm">每天总奖励超过 10 分钟，可得 1 颗星星。</p>
            <button
              type="button"
              onClick={() => setRedeemSheetOpen(false)}
              className="mt-4 w-full rounded-full bg-white py-3 font-bold text-cocoa shadow-sm"
            >
              知道啦
            </button>
          </>
        )}
      </Sheet>

      {/* 星星人工调整（家长操作） */}
      <StarAdjustSheet
        open={adjustSheetOpen}
        childId={child?.id}
        onClose={() => setAdjustSheetOpen(false)}
      />

      {/* 家长 PIN 门禁 */}
      <PinGateSheet
        open={pinGateOpen}
        title="家长确认"
        onSuccess={runPendingOp}
        onClose={closePinGate}
      />

      {/* 兑换成功庆祝 */}
      {celebrated && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          onClick={() => setCelebrated(null)}
        >
          <div className="animate-pop rounded-[26px] bg-cream p-8 text-center shadow-xl">
            <p className="text-6xl">{celebrated.emoji}</p>
            <p className="mt-3 text-xl font-bold">兑换成功！</p>
            <p className="mt-1 text-sm text-cocoa/60">「{celebrated.name}」已加入礼物记录 🎉</p>
          </div>
        </div>
      )}
    </div>
  )
}
