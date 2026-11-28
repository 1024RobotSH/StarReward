import { Card } from '../../../components/common/Card'
import type { RewardResult } from '../../../engines/rewardEngine'

/**
 * 今日奖励区域（三分类：基础 / 任务 / 当天奖励）+ 获星动画。
 */
export function HomeRewardBreakdown({
  result,
  statusLabel,
  statusEmoji,
  onOpenStatusSheet,
  onOpenDayBonusSheet,
  onCelebrate,
}: {
  result: RewardResult | null
  statusLabel: string
  statusEmoji: string
  onOpenStatusSheet: () => void
  onOpenDayBonusSheet: () => void
  onCelebrate: boolean
}) {
  return (
    <section className="mt-4">
      <Card>
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-lg font-bold">今日奖励</h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onOpenStatusSheet}
              className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold shadow-sm"
            >
              {statusEmoji} {statusLabel}
            </button>
            <button
              type="button"
              onClick={onOpenDayBonusSheet}
              className="rounded-full bg-sun px-3 py-1.5 text-xs font-bold text-[#5B3E12] shadow-sm"
            >
              ⚡ 当天奖励
            </button>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3 rounded-2xl bg-softblue px-3 py-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-lg">
              🏆
            </span>
            <span className="flex-1">
              <span className="block text-sm font-bold leading-tight">基础奖励</span>
              <span className="block text-xs text-muted">完成 2 项及以上 +5 分钟</span>
            </span>
            <span className="shrink-0 text-lg font-extrabold">
              {result?.baseBonusMinutes ?? 0}′
            </span>
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-softgreen px-3 py-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-lg">
              ✅
            </span>
            <span className="flex-1">
              <span className="block text-sm font-bold leading-tight">任务时长</span>
              <span className="block text-xs text-muted">每项基础 2 分钟 + 任务奖励</span>
            </span>
            <span className="shrink-0 text-lg font-extrabold">{result?.taskMinutes ?? 0}′</span>
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-sun-soft px-3 py-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-lg">
              ⚡
            </span>
            <span className="flex-1">
              <span className="block text-sm font-bold leading-tight">当天奖励</span>
              <span className="block text-xs text-muted">表现优异额外奖励（最多 5 分钟）</span>
            </span>
            <span className="shrink-0 text-lg font-extrabold">
              {result?.dayBonusMinutes ?? 0}′
            </span>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
          <span className="text-base font-bold">今日总奖励</span>
          <span className="text-xl font-extrabold">{result?.totalMinutes ?? 0}分钟</span>
        </div>
        {result && result.starEarned === 1 && (
          <p className={`mt-2 text-center text-base font-bold text-[#A8700C] ${onCelebrate ? 'animate-pop' : ''}`}>
            🌟 恭喜获得一颗星星！
          </p>
        )}
      </Card>
    </section>
  )
}
