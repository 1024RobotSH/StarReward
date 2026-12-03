import dayjs from 'dayjs'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Card } from '../../components/common/Card'
import { db } from '../../database/db'
import { computePeriodStats } from '../../engines/statisticsEngine'
import { getSpentInMonth, getStarBalance } from '../../services/starService'
import {
  getFirstStarDate,
  getMonthBackfillCount,
  getMonthCategoryStats,
  getPeriodInputs,
  getYearStats,
  getYearTrend,
} from '../../services/statisticsService'
import { WEEKDAY_LABELS } from '../../utils/constants'
import { monthKeyOf, weekRangeOf } from '../../utils/calendar'
import { todayKey } from '../../utils/dateKey'

/**
 * 成长页（统计页去重方案 第六章）：周 / 月 / 年三个时间尺度，取消日统计。
 * - 周：四宫格 + 概览（统计周期/连续天数）+ 每日完成趋势柱图
 * - 月：四宫格 + 概览（兑换/余额/补录）+ 任务分类进度条 + 本月亮点
 * - 年：年度四指标 + 12 月星星迷你条 + 年度里程碑
 * - 顶部「今年 ⭐ N」胶囊保留年度上下文；成长点评随周期变化。
 * 统计口径：R4（特殊日与无任务日不计入完成率分母）。
 */

type Period = 'week' | 'month' | 'year'

const PERIOD_LABELS: Record<Period, string> = { week: '周', month: '月', year: '年' }

/** 日期键 → M月D日 */
function formatShortDate(key: string): string {
  return dayjs.utc(key).format('M月D日')
}

/** 日期键 → M.D（统计周期显示） */
function formatDotDate(key: string): string {
  return dayjs.utc(key).format('M.D')
}

export function Growth() {
  const today = useMemo(() => todayKey(), [])
  const year = today.slice(0, 4)
  const [period, setPeriod] = useState<Period>('week')
  const [showTable, setShowTable] = useState(false)

  const child = useLiveQuery(() => db.childProfiles.toCollection().first(), [])
  const periodInputs = useLiveQuery(
    () =>
      child && period !== 'year'
        ? getPeriodInputs(child.id!, today, period)
        : undefined,
    [child?.id, period, today],
  )
  const yearTrend = useLiveQuery(
    () => (child ? getYearTrend(child.id!, year) : undefined),
    [child?.id, year],
  )
  const yearStats = useLiveQuery(
    () => (child && period === 'year' ? getYearStats(child.id!, year) : undefined),
    [child?.id, period, year],
  )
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
  const monthFirstStar = useLiveQuery(
    () =>
      child && period === 'month'
        ? getFirstStarDate(child.id!, `${monthKeyOf(today)}-01`, `${monthKeyOf(today)}-31`)
        : undefined,
    [child?.id, period, today],
  )
  const yearFirstStar = useLiveQuery(
    () =>
      child && period === 'month'
        ? getFirstStarDate(child.id!, `${year}-01-01`, `${year}-12-31`)
        : undefined,
    [child?.id, period, year],
  )

  const stats = periodInputs ? computePeriodStats(periodInputs) : undefined
  const weekInputs = period === 'week' ? (periodInputs ?? []) : []
  const weekRange = weekRangeOf(today)
  // 实际获得分钟数：基础奖励 + 任务时长 + 当天奖励（不含结转、不含封顶），与周柱图同一口径
  const earnedMinutes =
    periodInputs?.reduce((sum, day) => sum + day.taskMinutes + day.bonusMinutes, 0) ?? 0
  const weekEarnedMinutes = weekInputs.map((day) => day.taskMinutes + day.bonusMinutes)
  const maxEarnedMinutes = Math.max(1, ...weekEarnedMinutes)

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

  /** 四宫格指标：周/月共用一套，年视图换年度口径（去重方案 6.3） */
  const tiles =
    period === 'year'
      ? [
          { label: '累计星星', value: `${yearStats?.totalStars ?? 0} 颗`, emoji: '⭐', main: true, color: 'text-sun-deep' },
          { label: '获星天数', value: `${yearStats?.starDays ?? 0} 天`, emoji: '🌟', bg: 'bg-softpink', color: 'text-coral' },
          { label: '正常学习日', value: `${yearStats?.normalDays ?? 0} 天`, emoji: '📗', bg: 'bg-softblue', color: 'text-sky' },
          { label: '最长连续', value: `${yearStats?.longestStreak ?? 0} 天`, emoji: '🔥', bg: 'bg-softgreen', color: 'text-mint' },
        ]
      : [
          { label: '完成率', value: `${stats?.rate ?? 0}%`, emoji: '📈', main: true, color: 'text-coral' },
          { label: '获得星星', value: `${stats?.stars ?? 0} 颗`, emoji: '⭐', bg: 'bg-softpink', color: 'text-sun-deep' },
          { label: '奖励时长', value: `${earnedMinutes} 分钟`, emoji: '⏱️', bg: 'bg-softgreen', color: 'text-mint' },
          { label: '正常学习日', value: `${stats?.normalDays ?? 0} 天`, emoji: '📗', bg: 'bg-softblue', color: 'text-sky' },
        ]

  /** 成长点评文案（正向激励，随周期变化） */
  const growthText = (() => {
    if (period === 'year') {
      const stars = yearStats?.totalStars ?? 0
      return stars > 0
        ? `今年收获了 ${stars} 颗星星，明年继续加油！`
        : '新的一年，从完成第一项任务开始吧！'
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
        <div className="flex items-center gap-1.5">
          {period !== 'year' && (
            <span className="rounded-full bg-sun-soft px-2.5 py-1 text-[10px] font-extrabold text-[#8A6412]">
              今年 ⭐ {yearTotalStars}
            </span>
          )}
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
        </div>
      </header>

      {/* 四宫格关键指标（数字 25px） */}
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
            <p className={`mt-1 text-[26px] font-black leading-tight ${tile.color ?? ''}`}>
              {tile.value}
            </p>
          </Card>
        ))}
      </div>

      {/* 概览卡（合并为一张紧凑卡） */}
      <Card className="mt-3">
        <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[11px] text-cocoa/70">
          {period === 'year' ? (
            <>
              <span>
                {year} 年 · 已记录 <b className="text-xs">{yearStats?.recordedDays ?? 0} 天</b>
              </span>
              <span>
                补录 <b className="text-xs">{yearStats?.backfillCount ?? 0} 次</b>
              </span>
              <span>
                兑换 <b className="text-xs">{yearStats?.redemptionCount ?? 0} 次</b>
              </span>
            </>
          ) : (
            <>
              <span>
                计划任务 <b className="text-xs">{stats?.plannedCount ?? 0}</b>
              </span>
              <span>
                完成任务 <b className="text-xs">{stats?.completedCount ?? 0}</b>
              </span>
              <span>
                特殊状态日 <b className="text-xs">{stats?.specialDays ?? 0} 天</b>
              </span>
            </>
          )}
        </div>
        <div className="my-2.5 h-px bg-line" />
        {period === 'week' && (
          <p className="text-[11px] text-cocoa/70">
            统计周期：{formatDotDate(weekRange.start)} – {formatDotDate(weekRange.end)}
          </p>
        )}
        {period === 'month' && (
          <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[11px] text-cocoa/70">
            <span>
              本月兑换 <b className="text-xs">{spentInMonth ?? '…'} 颗</b>
            </span>
            <span>
              当前余额 <b className="text-xs">{starBalance ?? '…'} 颗</b>
            </span>
            <span>
              历史补录 <b className="text-xs">{backfillCount ?? '…'} 次</b>
            </span>
          </div>
        )}
        <span className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-sun-soft px-2.5 py-1 text-[11px] font-bold text-[#A8700C]">
          🔥 连续正常学习 {stats?.streak ?? 0} 天
        </span>
      </Card>

      {/* 周视图独有：每日完成趋势柱图 */}
      {period === 'week' && (
        <Card className="mt-3">
          <p className="text-sm font-bold">每日奖励趋势（本周）</p>
          <p className="mb-3 text-[10px] text-muted">
            本周每天实际获得的分钟数（不含结转）· ⭐ 表示当天获星
          </p>
          <div className="flex h-[96px] items-end gap-1.5 border-b border-line px-1">
            {weekInputs.map((day, index) => {
              const earned = weekEarnedMinutes[index]
              const hasStar = day.starEarned === 1
              return (
                <div key={day.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <span
                    className={`text-[10px] leading-none tabular-nums ${
                      earned > 0 ? 'font-extrabold text-cocoa' : 'text-muted'
                    }`}
                  >
                    {earned}
                  </span>
                  <div
                    className={`w-full max-w-[24px] rounded-t-md ${
                      earned > 0 ? 'bg-gradient-to-t from-sun to-sun-deep' : 'bg-[#EDE2D1]'
                    }`}
                    style={{
                      height:
                        earned > 0
                          ? `${Math.max(8, Math.round((earned / maxEarnedMinutes) * 48))}px`
                          : '4px',
                    }}
                  />
                  <span
                    className={`text-[10px] leading-none ${
                      hasStar ? 'font-extrabold text-[#A8700C]' : 'text-muted'
                    }`}
                  >
                    {WEEKDAY_LABELS[index]}
                    {hasStar ? ' ⭐' : ''}
                  </span>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      {/* 月视图独有：任务分类进度条 */}
      {period === 'month' && categoryStats && categoryStats.length > 0 && (
        <Card className="mt-3">
          <p className="mb-2 text-sm font-bold">任务分类统计（本月）</p>
          {categoryStats.map((item) => {
            const percent = item.planned > 0 ? Math.round((item.completed / item.planned) * 100) : 0
            return (
              <div key={item.category} className="mb-2.5 last:mb-0">
                <div className="mb-1 flex justify-between text-xs">
                  <b>{item.category}</b>
                  <span className="text-muted">
                    {item.completed} / {item.planned}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#F1E7D7]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sun to-sun-deep"
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </div>
            )
          })}
          <p className="mt-2 text-[10px] text-muted">按家长设置的分类汇总本月完成情况</p>
        </Card>
      )}

      {/* 月视图独有：本月亮点里程碑 */}
      {period === 'month' && monthFirstStar && (
        <Card className="mt-3 flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sun-soft text-lg">
            🌟
          </span>
          <span>
            <b className="block text-xs">本月亮点 · {formatShortDate(monthFirstStar)}</b>
            <span className="text-[11px] text-cocoa/70">
              {monthFirstStar === yearFirstStar ? '获得今年第 1 颗星星' : '本月第一次获星'}
            </span>
          </span>
        </Card>
      )}

      {/* 年视图独有：12 月星星迷你条 + 年度里程碑 */}
      {period === 'year' && (
        <>
          <Card className="mt-3">
            <p className="text-sm font-bold">{year} 年每月获得星星</p>
            <p className="mb-3 text-[10px] text-muted">
              今年累计 {yearTotalStars} 颗 · {currentMonthPoint?.label ?? currentMonthLabel} 收获{' '}
              {currentMonthPoint?.stars ?? 0} 颗
            </p>
            <div className="flex h-12 items-end gap-1">
              {chartData.map((point, index) => (
                <div key={point.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <div
                    className={`w-full rounded-t ${point.stars > 0 ? 'bg-gradient-to-t from-[#FFD777] to-sun-deep' : 'bg-[#EFE4D2]'}`}
                    style={{
                      height:
                        point.stars > 0
                          ? `${Math.max(6, Math.round((point.stars / Math.max(maxStars, 1)) * 32))}px`
                          : '4px',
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
              className="mt-2.5 text-[10px] text-[#A8700C] underline underline-offset-2"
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

          {yearStats?.firstStarDate && (
            <Card className="mt-3 flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sun-soft text-lg">
                🎉
              </span>
              <span>
                <b className="block text-xs">年度里程碑</b>
                <span className="text-[11px] text-cocoa/70">
                  第一颗星星 · {formatShortDate(yearStats.firstStarDate)}
                </span>
              </span>
            </Card>
          )}
        </>
      )}

      {/* 成长点评卡（文案随周期变化） */}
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
