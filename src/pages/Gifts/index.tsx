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

/** 目标里程碑刻度：0 / 1/3 / 2/3 / 目标 */
function milestonesOf(target: number): number[] {
  const third = Math.round(target / 3)
  const marks = [0, third, third * 2, target]
  return [...new Set(marks)]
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

  /** 累计获得 / 已兑换（由流水推导） */
  const totalEarned = (transactions ?? []).reduce((sum, tx) => sum + Math.max(0, tx.amount), 0)
  const totalSpent = (transactions ?? []).reduce((sum, tx) => sum - Math.min(0, tx.amount), 0)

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
        <p className="mt-0.5 text-[52px] font-black leading-[1.1] text-white [text-shadow:0_2px_0_rgba(160,105,20,0.15)]">
          {balance}
          <small className="ml-1 text-[17px] font-bold">颗</small>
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

      {/* 礼物目标（里程碑进度） */}
      <Card className="mt-4">
        {gift ? (
          <>
            <p className="flex items-center gap-1.5 text-base font-bold">
              {gift.image || '🧱'} 想要的礼物：{gift.name}
              {!canRedeem && (
                <span className="ml-auto rounded-lg bg-softpink px-2 py-0.5 text-[11px] font-bold text-[#B95C42]">
                  还差 {gift.targetStars - balance} 颗
                </span>
              )}
            </p>
            <p className="mt-1.5 text-[11px] text-cocoa/70">
              目标 {gift.targetStars} 颗 · 当前 {balance} 颗 · 家长可更换礼物
            </p>
            <div className="mt-3">
              <ProgressBar value={balance} max={gift.targetStars} />
            </div>
            <div className="mt-1.5 flex justify-between text-[10px] text-muted">
              {milestonesOf(gift.targetStars).map((mark, index) => (
                <span key={mark}>
                  {mark}
                  {index === milestonesOf(gift.targetStars).length - 1 ? ' 🎁' : ''}
                </span>
              ))}
            </div>
            <p className="mt-2.5 text-sm font-bold text-[#B26B18]">
              {canRedeem ? (
                <>🌟 已达到目标，可以兑换啦！</>
              ) : (
                <>
                  再攒 <b className="text-xl">{gift.targetStars - balance} 颗</b> 就可以兑换啦！
                </>
              )}
            </p>
          </>
        ) : (
          <p className="text-sm text-cocoa/60">
            还没有设置礼物目标，请在「我的」→「目标礼物」中配置。
          </p>
        )}
        <button
          type="button"
          onClick={openRedeemSheet}
          disabled={busy || !canRedeem}
          className={`mt-3 w-full rounded-full py-3.5 text-[15px] font-extrabold ${
            canRedeem
              ? 'bg-sun text-[#5B3E12] shadow-[0_4px_0_#E3A52E]'
              : 'bg-[#EFE7DC] text-[#A99B8A]'
          }`}
        >
          {!gift
            ? '🔒 请先设置礼物目标'
            : canRedeem
              ? '🌟 达到目标，兑换礼物！'
              : `🔒 还差 ${gift.targetStars - balance} 颗，暂不能兑换`}
        </button>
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
        {!gift ? (
          <p className="text-sm">还没有设置礼物目标，请在「我的」→「目标礼物」中配置。</p>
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
              还差 <span className="font-bold">{gift.targetStars - balance}颗</span> 星星才能兑换「
              {gift.name}」，继续加油哦！💪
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
