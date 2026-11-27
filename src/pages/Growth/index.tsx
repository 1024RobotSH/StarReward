import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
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
 * 图表遵循单一坐标轴原则：获星用柱状图、完成率用折线图，分别展示。
 */

/** 图表角色色（品牌色适配，浅色表面；文字始终使用可可棕墨色） */
const CHART = {
  surface: '#FFFFFF',
  ink: '#6B4F3A',
  inkSoft: 'rgba(107, 79, 58, 0.60)',
  grid: 'rgba(107, 79, 58, 0.10)',
  axis: 'rgba(107, 79, 58, 0.25)',
  bar: '#FFD54F',
  line: '#6B4F3A',
} as const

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
  const maxStars =
    chartData.length > 0 ? Math.max(...chartData.map((point) => point.stars)) : 0
  const maxStarsUnique = chartData.filter((point) => point.stars === maxStars).length === 1
  const lastIndex = chartData.length - 1

  const tiles = [
    { label: '完成率', value: `${stats?.rate ?? 0}%`, emoji: '📈', bg: 'bg-softblue' },
    { label: '获得星星', value: `${stats?.stars ?? 0}颗`, emoji: '⭐', bg: 'bg-softpink' },
    { label: '奖励分钟', value: `${stats?.totalMinutes ?? 0}分`, emoji: '⏱️', bg: 'bg-softgreen' },
    { label: '正常学习日', value: `${stats?.normalDays ?? 0}天`, emoji: '📚', bg: 'bg-white/60' },
  ]

  const renderLastDot = (props: { cx?: number; cy?: number; index?: number; payload?: { completionRate?: number } }) => {
    const { cx, cy, index, payload } = props
    if (cx === undefined || cy === undefined || index === undefined) return null
    if (index !== lastIndex) return null
    return (
      <g>
        <circle cx={cx} cy={cy} r={4} fill={CHART.line} stroke={CHART.surface} strokeWidth={2} />
        <text x={cx} y={cy - 10} textAnchor="middle" fontSize={11} fontWeight={700} fill={CHART.ink}>
          {`${payload?.completionRate ?? 0}%`}
        </text>
      </g>
    )
  }

  return (
    <div className="px-5 pt-2 pb-32">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold">成长记录</h1>
        <div className="flex rounded-full bg-white/80 p-1 shadow-sm">
          {(Object.keys(PERIOD_LABELS) as Period[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`rounded-full px-4 py-1.5 text-sm font-bold ${
                period === key ? 'bg-sun text-cocoa' : 'text-cocoa/50'
              }`}
            >
              {PERIOD_LABELS[key]}
            </button>
          ))}
        </div>
      </header>

      {/* 统计瓦片（分色显示，R19） */}
      <div className="grid grid-cols-2 gap-3">
        {tiles.map((tile) => (
          <Card key={tile.label} className={`p-3 ${tile.bg}`}>
            <p className="flex items-center gap-1.5 text-xs text-cocoa/60">
              <span>{tile.emoji}</span>
              {tile.label}
            </p>
            <p className="mt-1 text-2xl font-bold">{tile.value}</p>
          </Card>
        ))}
      </div>

      {/* 周期明细 */}
      <Card className="mt-4">
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span>计划任务：{stats?.plannedCount ?? 0}</span>
          <span>完成任务：{stats?.completedCount ?? 0}</span>
          <span>特殊状态日：{stats?.specialDays ?? 0}天</span>
          <span>连续正常学习日：{stats?.streak ?? 0}天</span>
        </div>
        {period === 'month' && (
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <span>本月兑换：{spentInMonth ?? '…'}颗</span>
            <span>当前余额：{starBalance ?? '…'}颗</span>
            <span>历史补录：{backfillCount ?? '…'}次</span>
          </div>
        )}
        {period === 'day' && comment && (
          <p className="mt-2 text-sm">
            {DAY_STATUS_META[periodInputs?.[0]?.status ?? 'normal'].emoji}{' '}
            {DAY_STATUS_META[periodInputs?.[0]?.status ?? 'normal'].label} ·{' '}
            {comment.parentComment || comment.autoComment}
          </p>
        )}
      </Card>

      {/* 周完成趋势 */}
      {period === 'week' && (
        <Card className="mt-4">
          <p className="mb-2 text-sm font-bold">每日完成趋势（本周）</p>
          <div className="flex h-16 items-end gap-1.5">
            {weekInputs.map((day, index) => {
              const ratio = day.plannedCount > 0 ? day.completedCount / day.plannedCount : 0
              return (
                <div key={day.date} className="flex flex-1 flex-col items-center justify-end gap-1">
                  <div
                    className={`w-full rounded-t-md ${ratio > 0 ? 'bg-sun/70' : 'bg-cocoa/15'}`}
                    style={{ height: ratio > 0 ? `${Math.max(10, Math.round(ratio * 44))}px` : '4px' }}
                  />
                  <span className="text-[10px] text-cocoa/50">{WEEKDAY_LABELS[index]}</span>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      {/* 月度任务分类统计 */}
      {period === 'month' && categoryStats && categoryStats.length > 0 && (
        <Card className="mt-4">
          <p className="mb-2 text-sm font-bold">任务分类统计（本月）</p>
          {categoryStats.map((item) => (
            <div key={item.category} className="flex items-center gap-3 border-t border-cocoa/10 py-2 text-sm first:border-t-0 first:pt-0">
              <span className="flex-1">{item.category}</span>
              <span className="text-cocoa/60">
                {item.completed}/{item.planned}
              </span>
            </div>
          ))}
        </Card>
      )}

      {/* 年度趋势 */}
      <Card className="mt-4">
        <p className="mb-1 text-sm font-bold">{today.slice(0, 4)} 年每月获得星星</p>
        <ResponsiveContainer width="100%" height={170}>
          <BarChart data={chartData} margin={{ top: 16, right: 8, left: -14, bottom: 0 }} barCategoryGap="26%">
            <CartesianGrid vertical={false} stroke={CHART.grid} strokeWidth={1} />
            <XAxis
              dataKey="label"
              interval={0}
              tickLine={false}
              axisLine={{ stroke: CHART.axis }}
              tick={{ fontSize: 11, fill: CHART.inkSoft }}
            />
            <YAxis
              allowDecimals={false}
              width={30}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: CHART.inkSoft }}
            />
            <Tooltip
              cursor={{ fill: 'rgba(107, 79, 58, 0.06)' }}
              contentStyle={{
                borderRadius: 12,
                border: '1px solid rgba(107, 79, 58, 0.15)',
                fontSize: 12,
                color: CHART.ink,
              }}
            />
            <Bar dataKey="stars" name="获得星星" fill={CHART.bar} maxBarSize={24} radius={[4, 4, 0, 0]}>
              <LabelList
                dataKey="stars"
                position="top"
                offset={6}
                fill={CHART.ink}
                fontSize={11}
                formatter={(value: unknown) =>
                  maxStarsUnique && value === maxStars ? String(value) : ''
                }
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>

        <p className="mt-2 mb-1 text-sm font-bold">{today.slice(0, 4)} 年每月任务完成率</p>
        <ResponsiveContainer width="100%" height={170}>
          <LineChart data={chartData} margin={{ top: 16, right: 16, left: -14, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} strokeWidth={1} />
            <XAxis
              dataKey="label"
              interval={0}
              tickLine={false}
              axisLine={{ stroke: CHART.axis }}
              tick={{ fontSize: 11, fill: CHART.inkSoft }}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              width={30}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: CHART.inkSoft }}
            />
            <Tooltip
              cursor={{ stroke: CHART.axis, strokeWidth: 1 }}
              contentStyle={{
                borderRadius: 12,
                border: '1px solid rgba(107, 79, 58, 0.15)',
                fontSize: 12,
                color: CHART.ink,
              }}
            />
            <Line
              type="monotone"
              dataKey="completionRate"
              name="完成率"
              stroke={CHART.line}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              dot={false}
              activeDot={{ r: 4.5, fill: CHART.line, stroke: CHART.surface, strokeWidth: 2 }}
            />
            <Line
              type="monotone"
              dataKey="completionRate"
              dot={renderLastDot}
              stroke="none"
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>

        {/* 数据表格（辅助通道） */}
        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          className="mt-2 text-xs text-cocoa/70 underline underline-offset-2"
        >
          {showTable ? '收起数据表格' : '查看数据表格'}
        </button>
        {showTable && (
          <table className="mt-2 w-full text-xs">
            <thead>
              <tr className="text-cocoa/60">
                <th className="py-1 text-left font-normal">月份</th>
                <th className="py-1 text-right font-normal">获星（颗）</th>
                <th className="py-1 text-right font-normal">完成率</th>
                <th className="py-1 text-right font-normal">兑换（次）</th>
              </tr>
            </thead>
            <tbody>
              {chartData.map((point) => (
                <tr key={point.label} className="border-t border-cocoa/10">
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
    </div>
  )
}
