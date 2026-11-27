import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { Card } from '../../components/common/Card'
import { PinGateSheet } from '../../components/parent/PinGateSheet'
import { ProgressBar } from '../../components/common/ProgressBar'
import { Sheet } from '../../components/common/Sheet'
import { StarAdjustSheet } from '../../components/star/StarAdjustSheet'
import { db } from '../../database/db'
import { getActiveGift, listRedemptions, redeemGift } from '../../services/giftService'
import { hasPin, isParentUnlocked, unlockParentSession, verifyPin } from '../../services/pinService'
import { getStarBalance, listTransactions } from '../../services/starService'

/**
 * 礼物页（PRD 3.2）：星星余额、礼物目标、兑换、历史兑换、星星流水。
 * 余额由流水推导（PRD 7.1），兑换与扣星在同一事务中完成（PRD 7.3）。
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
  const gift = useLiveQuery(() => (child ? getActiveGift(child.id!) : undefined), [child?.id])
  const redemptions = useLiveQuery(
    () => (child ? listRedemptions(child.id!) : undefined),
    [child?.id],
  )
  const transactions = useLiveQuery(
    () => (child ? listTransactions(child.id!) : undefined),
    [child?.id],
  )

  const [redeemSheetOpen, setRedeemSheetOpen] = useState(false)
  const [redeemError, setRedeemError] = useState('')
  const [needsPin, setNeedsPin] = useState(false)
  const [redeemPin, setRedeemPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [celebrated, setCelebrated] = useState<{ name: string; emoji: string } | null>(null)
  const [adjustSheetOpen, setAdjustSheetOpen] = useState(false)
  const [gateOpen, setGateOpen] = useState(false)
  const pendingOp = useRef<(() => void) | null>(null)

  /** 家长操作门禁：设置家长 PIN 后需验证（未设置时仅确认弹窗保护） */
  const requireParent = (op: () => void) => {
    if (hasPin() && !isParentUnlocked()) {
      pendingOp.current = op
      setGateOpen(true)
      return
    }
    op()
  }

  const loading =
    !child || balance === undefined || redemptions === undefined || transactions === undefined
  const canRedeem = gift !== undefined && balance !== undefined && balance >= gift.targetStars

  const openRedeemSheet = () => {
    setRedeemError('')
    setRedeemPin('')
    setNeedsPin(hasPin() && !isParentUnlocked())
    setRedeemSheetOpen(true)
  }

  const handleRedeem = async () => {
    if (!child || !gift || busy) return
    setBusy(true)
    setRedeemError('')
    try {
      const redemption = await redeemGift(child.id!, gift.id!)
      setRedeemSheetOpen(false)
      setCelebrated({ name: redemption.giftNameSnapshot, emoji: gift.image || '🎁' })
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
          <h1 className="text-xl font-bold">我的礼物</h1>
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
        <h1 className="text-xl font-bold">我的礼物</h1>
      </header>

      {/* 星星账户（余额由流水推导） */}
      <Card>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs text-cocoa/60">当前星星余额</p>
            <p className="mt-1 text-4xl font-bold">⭐ {balance} 颗</p>
          </div>
          <button
            type="button"
            onClick={() => requireParent(() => setAdjustSheetOpen(true))}
            className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-cocoa shadow-sm"
          >
            ⭐ 人工调整
          </button>
        </div>
        <p className="mt-2 text-xs text-cocoa/50">余额由星星流水自动计算，跨月不清零</p>
      </Card>

      {/* 礼物目标 */}
      <Card className="mt-4">
        {gift ? (
          <>
            <p className="mb-2 text-sm font-bold">
              {gift.image || '🎁'} 想要的礼物：{gift.name}
            </p>
            <p className="mb-1 text-sm">目标星星：{gift.targetStars}颗</p>
            <ProgressBar value={balance} max={gift.targetStars} />
            <p className="mt-2 text-sm">
              {canRedeem ? (
                <span className="font-bold text-green-700">🌟 已达到目标，可以兑换啦！</span>
              ) : (
                <>
                  当前：{balance}颗 · 还差{' '}
                  <span className="font-bold">{gift.targetStars - balance}颗</span>
                </>
              )}
            </p>
          </>
        ) : (
          <p className="text-sm text-cocoa/60">
            还没有设置礼物目标，请在 家长设置 → 礼物目标设置 中配置。
          </p>
        )}
        <button
          type="button"
          onClick={openRedeemSheet}
          disabled={busy}
          className="mt-3 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow disabled:opacity-60"
        >
          🎁 申请兑换
        </button>
      </Card>

      {/* 历史兑换 */}
      <Card className="mt-4">
        <p className="mb-2 text-sm font-bold">历史兑换</p>
        {redemptions.length === 0 && (
          <p className="text-sm text-cocoa/50">还没有兑换记录，继续加油！💪</p>
        )}
        {redemptions.map((item) => (
          <div
            key={item.id}
            className="flex items-center gap-3 border-t border-cocoa/10 py-2 first:border-t-0 first:pt-0"
          >
            <span className="text-2xl">🎁</span>
            <span className="flex-1">
              <span className="block text-sm font-semibold">{item.giftNameSnapshot}</span>
              <span className="block text-xs text-cocoa/50">{item.redeemedAt.slice(0, 10)}</span>
            </span>
            <span className="text-sm font-bold">-{item.starsSpent}颗</span>
          </div>
        ))}
      </Card>

      {/* 星星流水 */}
      <Card className="mt-4">
        <p className="mb-2 text-sm font-bold">星星流水</p>
        {transactions.length === 0 && (
          <p className="text-sm text-cocoa/50">暂无流水记录。</p>
        )}
        {transactions.map((tx) => (
          <div
            key={tx.id}
            className="flex items-center gap-3 border-t border-cocoa/10 py-2 first:border-t-0 first:pt-0"
          >
            <span className="text-xl">{TX_EMOJI[tx.type] ?? '⭐'}</span>
            <span className="flex-1">
              <span className="block text-sm font-semibold">{tx.note}</span>
              <span className="block text-xs text-cocoa/50">
                {tx.date} · 余额 {tx.balanceBefore} → {tx.balanceAfter}
              </span>
            </span>
            <span
              className={`text-sm font-bold ${tx.amount > 0 ? 'text-green-700' : 'text-cocoa/60'}`}
            >
              {tx.amount > 0 ? '+' : ''}
              {tx.amount}颗
            </span>
          </div>
        ))}
      </Card>

      {/* 兑换确认面板 */}
      <Sheet open={redeemSheetOpen} title="申请兑换礼物" onClose={() => setRedeemSheetOpen(false)}>
        {!gift ? (
          <p className="text-sm">还没有设置礼物目标，请在 家长设置 → 礼物目标设置 中配置。</p>
        ) : canRedeem ? (
          <>
            <p className="text-sm">
              确定用 <span className="font-bold">{gift.targetStars}颗</span> 星星兑换「{gift.name}
              」吗？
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
                  className="mt-2 w-full rounded-2xl bg-white px-4 py-3 text-center text-2xl tracking-[0.5em] text-cocoa shadow-sm outline-none placeholder:text-base placeholder:tracking-normal placeholder:text-cocoa/30"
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
              className="mt-4 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow disabled:opacity-60"
            >
              {busy ? '兑换中…' : '确认兑换'}
            </button>
          </>
        ) : (
          <>
            <p className="text-sm">
              还差 <span className="font-bold">{gift.targetStars - balance}颗</span> 星星才能兑换「
              {gift.name}」，继续加油哦！💪
            </p>
            <p className="mt-2 text-sm">每完成 2 项以上任务，一天最多可以获得 1 颗星星。</p>
            <button
              type="button"
              onClick={() => setRedeemSheetOpen(false)}
              className="mt-4 w-full rounded-2xl bg-white py-3 font-bold text-cocoa shadow-sm"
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
        open={gateOpen}
        title="家长确认"
        onSuccess={() => {
          setGateOpen(false)
          const op = pendingOp.current
          pendingOp.current = null
          if (op) op()
        }}
        onClose={() => {
          setGateOpen(false)
          pendingOp.current = null
        }}
      />

      {/* 兑换成功庆祝 */}
      {celebrated && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          onClick={() => setCelebrated(null)}
        >
          <div className="animate-pop rounded-3xl bg-cream p-8 text-center shadow-xl">
            <p className="text-6xl">{celebrated.emoji}</p>
            <p className="mt-3 text-xl font-bold">兑换成功！</p>
            <p className="mt-1 text-sm text-cocoa/60">「{celebrated.name}」已加入礼物记录 🎉</p>
          </div>
        </div>
      )}
    </div>
  )
}
