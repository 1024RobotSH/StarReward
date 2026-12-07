import { ProgressBar } from '../../../components/common/ProgressBar'
import type { RewardResult } from '../../../engines/rewardEngine'
import { useGreeting } from '../../../utils/greeting'

/**
 * 首页 Hero：顶部标题 + 星星余额胶囊 + 进度环 + 今日奖励大数字 + 获星进度条。
 * 由 Home 传入所有派生数据（result/balance/child/today 等），保持纯展示。
 */
export function HomeHero({
  dateLabel,
  weekdayLabel,
  balance,
  childName,
  activeCount,
  completedCount,
  result,
  displayTotalMinutes,
  minutesToStar,
  celebrate,
}: {
  dateLabel: string
  weekdayLabel: string
  balance: number | undefined
  childName?: string
  activeCount: number
  completedCount: number
  result: RewardResult | null
  /** 今日奖励合计（各行之和，含结转），与奖励卡片的总奖励保持一致 */
  displayTotalMinutes: number
  minutesToStar: number
  celebrate: boolean
}) {
  const ringPercent = activeCount > 0 ? Math.round((completedCount / activeCount) * 100) : 0
  const greeting = useGreeting()

  return (
    <>
      {/* 顶部区域：标题 + 日期 + 星星余额胶囊 */}
      <header className="pt-8 pb-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold leading-tight tracking-tight">星愿 ✨</h1>
            <p className="mt-1 text-xs text-muted">
              {dateLabel} · {weekdayLabel}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-sm font-bold shadow-[0_4px_12px_rgba(133,99,48,0.06)]">
            ⭐ {balance ?? '…'}
          </span>
        </div>
      </header>

      {/* 今日进度 Hero（进度环 + 今日奖励大数字 + 全宽获星进度条） */}
      <div className="rounded-[26px] border border-[#F7D98A] bg-gradient-to-br from-sun-soft via-sun to-sun p-3.5 shadow-[0_10px_22px_rgba(230,170,50,0.18)]">
        <div className="flex items-center gap-3.5">
          <div
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full"
            style={{
              background: `conic-gradient(#22C18C 0 ${ringPercent}%, rgba(255,255,255,0.38) ${ringPercent}% 100%)`,
            }}
          >
            <div className="flex h-[50px] w-[50px] flex-col items-center justify-center rounded-full bg-[#FFDA82]">
              <b className="text-[17px] leading-none">
                {completedCount}/{activeCount}
              </b>
              <span className="mt-0.5 text-[10px] text-[#8A6412] font-bold">已完成</span>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-lg font-bold leading-tight">{greeting}，{childName}！</h3>
            <p className="text-[13px] text-[#7A591C]">今天也要加油呀 🌞</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[10px] font-bold text-[#7A591C]">今日奖励</p>
            <p className="text-[26px] font-black leading-none text-[#5B3E12]">
              {displayTotalMinutes}
              <span className="ml-0.5 text-xs font-bold">分钟</span>
            </p>
          </div>
        </div>
        {/* 全宽获星进度条 */}
        <div className="mt-2.5 rounded-2xl bg-white/80 px-3 py-2">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#7A591C]">
            <span className={`truncate ${celebrate ? 'animate-pop' : ''}`}>
              {result?.starEarned
                ? '🌟 已获得今日星星！'
                : activeCount > 0
                  ? `再得 ${minutesToStar} 分钟，收获 ⭐`
                  : '今天还没有任务，去「我的」添加吧'}
            </span>
            {activeCount > 0 && (
              <span className="shrink-0 tabular-nums">{displayTotalMinutes} / 10 分钟</span>
            )}
          </div>
          <div className="mt-1">
            <ProgressBar value={displayTotalMinutes} max={10} />
          </div>
        </div>
      </div>
    </>
  )
}
