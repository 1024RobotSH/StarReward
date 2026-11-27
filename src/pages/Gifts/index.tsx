import { useState } from 'react'
import { Card } from '../../components/common/Card'
import { ProgressBar } from '../../components/common/ProgressBar'
import { Sheet } from '../../components/common/Sheet'
import {
  MOCK_GIFT,
  MOCK_REDEMPTIONS,
  MOCK_STAR_SUMMARY,
  MOCK_STAR_TRANSACTIONS,
} from '../../mocks/mockData'

/**
 * 礼物页：星星余额与礼物兑换（PRD 3.2）。
 * Phase 1 演示数据；兑换与流水逻辑 Phase 3 实现。
 */
export function Gifts() {
  const balance =
    MOCK_STAR_SUMMARY.earnedTotal - MOCK_STAR_SUMMARY.spentTotal + MOCK_STAR_SUMMARY.manualAdjust
  const remaining = MOCK_GIFT.targetStars - balance
  const canRedeem = balance >= MOCK_GIFT.targetStars
  const [redeemSheetOpen, setRedeemSheetOpen] = useState(false)

  return (
    <div className="px-5 pt-8 pb-32">
      <header className="mb-4">
        <h1 className="text-xl font-bold">我的礼物</h1>
      </header>

      {/* 星星账户 */}
      <Card>
        <p className="text-xs text-cocoa/60">当前星星余额</p>
        <p className="mt-1 text-4xl font-bold">⭐ {balance} 颗</p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-cocoa/60">
          <span>累计获得：{MOCK_STAR_SUMMARY.earnedTotal}颗</span>
          <span>累计兑换：{MOCK_STAR_SUMMARY.spentTotal}颗</span>
          <span>人工调整：{MOCK_STAR_SUMMARY.manualAdjust}颗</span>
        </div>
      </Card>

      {/* 礼物目标 */}
      <Card className="mt-4">
        <p className="mb-2 text-sm font-bold">
          {MOCK_GIFT.emoji} 想要的礼物：{MOCK_GIFT.name}
        </p>
        <p className="mb-1 text-sm">目标星星：{MOCK_GIFT.targetStars}颗</p>
        <ProgressBar value={balance} max={MOCK_GIFT.targetStars} />
        <p className="mt-2 text-sm">
          {canRedeem ? (
            <span className="font-bold text-green-700">🌟 已达到目标，可以兑换啦！</span>
          ) : (
            <>
              当前：{balance}颗 · 还差 <span className="font-bold">{remaining}颗</span>
            </>
          )}
        </p>
        <button
          type="button"
          onClick={() => setRedeemSheetOpen(true)}
          className="mt-3 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow"
        >
          🎁 申请兑换
        </button>
      </Card>

      {/* 历史兑换 */}
      <Card className="mt-4">
        <p className="mb-2 text-sm font-bold">历史兑换</p>
        {MOCK_REDEMPTIONS.map((item) => (
          <div key={item.id} className="flex items-center gap-3 border-t border-cocoa/10 py-2 first:border-t-0 first:pt-0">
            <span className="text-2xl">{item.emoji}</span>
            <span className="flex-1">
              <span className="block text-sm font-semibold">{item.name}</span>
              <span className="block text-xs text-cocoa/50">{item.date}</span>
            </span>
            <span className="text-sm font-bold">-{item.stars}颗</span>
          </div>
        ))}
      </Card>

      {/* 星星流水 */}
      <Card className="mt-4">
        <p className="mb-2 text-sm font-bold">星星流水</p>
        {MOCK_STAR_TRANSACTIONS.map((tx) => (
          <div key={tx.id} className="flex items-center gap-3 border-t border-cocoa/10 py-2 first:border-t-0 first:pt-0">
            <span className="flex-1">
              <span className="block text-sm font-semibold">{tx.label}</span>
              <span className="block text-xs text-cocoa/50">
                {tx.date} · 余额 {tx.balanceBefore} → {tx.balanceAfter}
              </span>
            </span>
            <span className={`text-sm font-bold ${tx.amount > 0 ? 'text-green-700' : 'text-cocoa/60'}`}>
              {tx.amount > 0 ? '+' : ''}
              {tx.amount}颗
            </span>
          </div>
        ))}
      </Card>

      {/* 兑换说明面板 */}
      <Sheet open={redeemSheetOpen} title="申请兑换礼物" onClose={() => setRedeemSheetOpen(false)}>
        {canRedeem ? (
          <>
            <p className="text-sm">
              确定用 <span className="font-bold">{MOCK_GIFT.targetStars}颗</span> 星星兑换
              「{MOCK_GIFT.name}」吗？
            </p>
            <p className="mt-2 text-sm">
              兑换需要家长输入 PIN 确认，该流程将在 Phase 3 实现。
            </p>
            <button
              type="button"
              onClick={() => setRedeemSheetOpen(false)}
              className="mt-4 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow"
            >
              演示：确认兑换
            </button>
          </>
        ) : (
          <>
            <p className="text-sm">
              还差 <span className="font-bold">{remaining}颗</span> 星星才能兑换「{MOCK_GIFT.name}
              」，继续加油哦！💪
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
    </div>
  )
}
