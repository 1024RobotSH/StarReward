import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { Card } from '../../components/common/Card'
import { db } from '../../database/db'
import { computePeriodStats } from '../../engines/statisticsEngine'
import { getDailyComment, syncDailyComment } from '../../services/commentService'
import { getSpentInMonth, getStarBalance } from '../../services/starService'
import {
  getMonthBackfillCount,
  getMonthCategoryStats,
  getPeriodInputs,
  getYearTrend,
} from '../../services/statisticsService'
import { DAY_STATUS_META, WEEKDAY_LABELS } from '../../utils/constants'
import { monthKeyOf } from '../../utils/calendar'
import { todayKey } from '../../utils/dateKey'

/**
 * 成长页：日/周/月统计与年度趋势（PRD 第十章），全部真实数据。
 * 统计口径：R4（特殊日与无任务日不计入完成率分母）。
 * 布局依据 UI 设计稿 03：四宫格关键指标、周柱状趋势、年度迷你条、成长点评。
 */

type Period = 'day' | 'week' | 'month'

const PERIOD_LABELS: Record<Period, string> = { day: '日', week: '周', month: '月' }

export function Growth() {
  const today = useMemo(() => todayKey(), [])
  const [period, setPeriod] = useState<Period>('week')
  const [showTable, setShowTable] = useState(false)

  const child = useLiveQuery(() => db.childProfiles.toCollection().first(), [])
  const periodInputs = useLiveQuery(
    () => (child ? getPeriodInputs(child.id!, today, period) : undefined),
    [child?.id, period, today],
  )
  const comment = useLiveQuery(
    () => (child ? getDailyComment(child.id!, today) : undefined),
    [child?.id, today],
  )

  // 自动点评持久化必须在 liveQuery 之外执行（写库）
  useEffect(() => {
    if (child) void syncDailyComment(child.id!, today)
  }, [child, today])
  const backfillCount = useLiveQuery(
    () => (child && period === 'month' ? getMonthBackfillCount(child.id!, monthKeyOf(today)) : undefined),
    [child?.id, period, today],
  )
  const categoryStats = useLiveQuery(
    () =>
      child && period === 'month'
        ? getMonthCategoryStats(child.id!, monthKeyOf(today))
        : undefined,
    [child?.id, period, today],
  )
  const spentInMonth = useLiveQuery(
    () => (child && period === 'month' ? getSpentInMonth(child.id!, monthKeyOf(today)) : undefined),
    [child?.id, period, today],
  )
  const starBalance = useLiveQuery(
    () => (child ? getStarBalance(child.id!) : undefined),
    [child?.id],
  )
  const yearTrend = useLiveQuery(
    () => (child ? getYearTrend(child.id!, today.slice(0, 4)) : undefined),
    [child?.id, today],
  )

  const stats = periodInputs ? computePeriodStats(periodInputs) : undefined
  const weekInputs = period === 'week' ? (periodInputs ?? []) : []

  const chartData = (yearTrend ?? []).map((point) => ({
    label: point.label,
    stars: point.stars,
    completionRate: point.rate,
    redemptions: point.redemptions,
  }))
  const maxStars = chartData.length > 0 ? Math.max(...chartData.map((point) => point.stars)) : 0
  const yearTotalStars = chartData.reduce((sum, point) => sum + point.stars, 0)
  const currentMonthLabel = `${Number(today.slice(5, 7))}月`
  const currentMonthPoint = chartData.find((point) => point.label === currentMonthLabel)

  const tiles = [
    { label: '完成率', value: `${stats?.rate ?? 0}%`, emoji: '📈', main: true },
    { label: '获得星星', value: `${stats?.stars ?? 0} 颗`, emoji: '⭐', bg: 'bg-softpink' },
    { label: '奖励时长', value: `${stats?.totalMinutes ?? 0} 分钟`, emoji: '⏱️', bg: 'bg-softgreen' },
    { label: '正常学习日', value: `${stats?.normalDays ?? 0} 天`, emoji: '📗', bg: 'bg-softblue' },
  ]

  /** 成长点评文案（正向激励，不用负面评价） */
  const growthText = (() => {
    if (period === 'day') {
      return (
        comment?.parentComment ||
        comment?.autoComment ||
        DAY_STATUS_META[periodInputs?.[0]?.status ?? 'normal'].label
      )
    }
    const done = stats?.completedCount ?? 0
    const stars = stats?.stars ?? 0
    if (period === 'week') {
      return `本周坚持完成 ${done} 项任务${stars > 0 ? `，获得 ${stars} 颗星星` : ''}，继续保持！`
    }
    return `本月完成 ${done} 项任务${stars > 0 ? `，收获 ${stars} 颗星星` : ''}，每一步都算数！`
  })()

  return (
    <div className="px-5 pt-2 pb-32">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold">成长记录</h1>
        <div className="flex rounded-full bg-[#F3EBDD] p-1 shadow-[inset_0_1px_2px_rgba(120,90,50,0.05)]">
          {(Object.keys(PERIOD_LABELS) as Period[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`rounded-full px-4 py-1.5 text-[13px] ${
                period === key
                  ? 'bg-white font-bold text-[#5B3E12] shadow-[0_2px_6px_rgba(120,90,50,0.12)]'
                  : 'text-muted'
              }`}
            >
              {PERIOD_LABELS[key]}
            </button>
          ))}
        </div>
      </header>

      {/* 四宫格关键指标（设计稿 03，数字放大） */}
      <div className="grid grid-cols-2 gap-2.5">
        {tiles.map((tile) => (
          <Card
            key={tile.label}
            className={`p-3 ${tile.main ? 'border-[#F7D98A] bg-gradient-to-br from-sun-soft to-sun' : tile.bg}`}
          >
            <p className={`flex items-center gap-1.5 text-[11px] ${tile.main ? 'text-[#7A591C]' : 'text-muted'}`}>
              <span>{tile.emoji}</span>
              {tile.label}
            </p>
            <p className={`mt-1 text-2xl font-extrabold leading-tight ${tile.main ? 'text-[#5B3E12]' : ''}`}>
              {tile.value}
            </p>
          </Card>
        ))}
      </div>

      {/* 周期明细 */}
      <Card className="mt-3">
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-cocoa/80">
          <span>计划任务：{stats?.plannedCount ?? 0}</span>
          <span>完成任务：{stats?.completedCount ?? 0}</span>
          <span>特殊状态日：{stats?.specialDays ?? 0}天</span>
        </div>
        <span className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-sun-soft px-2.5 py-1 text-[11px] font-bold text-[#A8700C]">
          🔥 连续正常学习 {stats?.streak ?? 0} 天
        </span>
        {period === 'month' && (
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-2.5 text-[13px] text-cocoa/80">
            <span>本月兑换：{spentInMonth ?? '…'}颗</span>
            <span>当前余额：{starBalance ?? '…'}颗</span>
            <span>历史补录：{backfillCount ?? '…'}次</span>
          </div>
        )}
      </Card>

      {/* 周完成趋势（柱条 + 获星标记） */}
      {period === 'week' && (
        <Card className="mt-3">
          <p className="mb-1 text-sm font-bold">每日完成趋势（本周）</p>
          <p className="mb-3 text-[11px] text-muted">本周每天完成的任务数 · ⭐ 表示当天获星</p>
          <div className="flex h-[96px] items-end gap-1.5 border-b border-line px-1 pb-0">
            {weekInputs.map((day, index) => {
              const ratio = day.plannedCount > 0 ? day.completedCount / day.plannedCount : 0
              const hasStar = day.starEarned === 1
              return (
                <div key={day.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <div
                    className={`w-full max-w-[26px] rounded-t-md ${
                      ratio > 0
                        ? hasStar
                          ? 'bg-gradient-to-t from-sun to-sun-deep'
                          : 'bg-[#FFDD8A]'
                        : 'bg-line'
                    }`}
                    style={{ height: ratio > 0 ? `${Math.max(10, Math.round(ratio * 56))}px` : '4px' }}
                  />
                  <span className={`text-[10px] leading-none ${hasStar ? 'font-bold text-[#A8700C]' : 'text-muted'}`}>
                    {WEEKDAY_LABELS[index]}
                    {hasStar ? ' ⭐' : ''}
                  </span>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      {/* 月度任务分类统计 */}
      {period === 'month' && categoryStats && categoryStats.length > 0 && (
        <Card className="mt-3">
          <p className="mb-1 text-sm font-bold">任务分类统计（本月）</p>
          {categoryStats.map((item) => (
            <div
              key={item.category}
              className="flex items-center gap-3 border-t border-line py-2 text-sm first:border-t-0 first:pt-1"
            >
              <span className="flex-1">{item.category}</span>
              <span className="text-muted">
                {item.completed}/{item.planned}
              </span>
            </div>
          ))}
        </Card>
      )}

      {/* 年度获星迷你条（设计稿 03：只突出有数据的月份） */}
      <Card className="mt-3">
        <p className="text-sm font-bold">{today.slice(0, 4)} 年每月获得星星</p>
        <p className="mb-3 text-[11px] text-muted">
          今年累计 {yearTotalStars} 颗 · {currentMonthPoint?.label ?? currentMonthLabel} 收获{' '}
          {currentMonthPoint?.stars ?? 0} 颗
        </p>
        <div className="flex h-[52px] items-end gap-1.5">
          {chartData.map((point, index) => (
            <div key={point.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <div
                className={`w-full rounded-t ${point.stars > 0 ? 'bg-sun' : 'bg-line'}`}
                style={{
                  height: point.stars > 0 ? `${Math.max(6, Math.round((point.stars / Math.max(maxStars, 1)) * 34))}px` : '4px',
                }}
              />
              <small className="text-[8px] leading-none text-muted">{index + 1}</small>
            </div>
          ))}
        </div>

        {/* 数据表格（辅助通道） */}
        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          className="mt-2.5 text-xs text-cocoa/70 underline underline-offset-2"
        >
          {showTable ? '收起数据表格' : '查看数据表格'}
        </button>
        {showTable && (
          <table className="mt-2 w-full text-xs">
            <thead>
              <tr className="text-muted">
                <th className="py-1 text-left font-normal">月份</th>
                <th className="py-1 text-right font-normal">获星（颗）</th>
                <th className="py-1 text-right font-normal">完成率</th>
                <th className="py-1 text-right font-normal">兑换（次）</th>
              </tr>
            </thead>
            <tbody>
              {chartData.map((point) => (
                <tr key={point.label} className="border-t border-line">
                  <td className="py-1">{point.label}</td>
                  <td className="py-1 text-right tabular-nums">{point.stars}</td>
                  <td className="py-1 text-right tabular-nums">{point.completionRate}%</td>
                  <td className="py-1 text-right tabular-nums">{point.redemptions}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {/* 成长点评卡 */}
      <Card className="mt-3 flex items-center gap-3">
        <span className="text-[28px]">🌈</span>
        <div>
          <b className="block text-[13px]">成长点评</b>
          <p className="text-xs text-cocoa/70">{growthText}</p>
        </div>
      </Card>
    </div>
  )
}
