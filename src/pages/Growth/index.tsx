import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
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
import {
  aggregateDays,
  currentMonthKey,
  getMockDay,
  getMockMonth,
  getMockWeek,
  getMockYearTrends,
  type PeriodStats,
} from '../../mocks/mockData'
import { getSpentInMonth, getStarBalance } from '../../services/starService'
import { DAY_STATUS_META, WEEKDAY_LABELS } from '../../utils/constants'
import { todayKey } from '../../utils/dateKey'

/**
 * 成长页：日/周/月统计与年度趋势（PRD 第十章）。
 * Phase 1 使用确定性演示数据；图表遵循单一坐标轴原则，
 * 获星用柱状图、完成率用折线图，分别展示。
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
  const [period, setPeriod] = useState<Period>('week')
  const [showTable, setShowTable] = useState(false)

  const stats: PeriodStats = useMemo(() => {
    if (period === 'day') return aggregateDays([getMockDay(todayKey())])
    if (period === 'week') return aggregateDays(getMockWeek(todayKey()))
    return aggregateDays(getMockMonth(currentMonthKey()))
  }, [period])

  const backfillCount = useMemo(
    () =>
      period === 'month'
        ? getMockMonth(currentMonthKey()).filter((d) => d.isBackfilled).length
        : 0,
    [period],
  )

  const weekDays = useMemo(
    () => (period === 'week' ? getMockWeek(todayKey()) : []),
    [period],
  )
  const dayMock = period === 'day' ? getMockDay(todayKey()) : null

  // 星星账户为真实数据（Phase 3），本月兑换与余额从流水推导
  const child = useLiveQuery(() => db.childProfiles.toCollection().first(), [])
  const spentInMonth = useLiveQuery(
    () => (child ? getSpentInMonth(child.id!, currentMonthKey()) : undefined),
    [child?.id],
  )
  const starBalance = useLiveQuery(
    () => (child ? getStarBalance(child.id!) : undefined),
    [child?.id],
  )
  const yearTrends = getMockYearTrends()
  const maxStars = Math.max(...yearTrends.map((p) => p.stars))
  const maxStarsUnique = yearTrends.filter((p) => p.stars === maxStars).length === 1
  const lastIndex = yearTrends.length - 1

  const tiles = [
    { label: '完成率', value: `${stats.rate}%` },
    { label: '获得星星', value: `${stats.stars}颗` },
    { label: '奖励分钟', value: `${stats.totalMinutes}分` },
    { label: '正常学习日', value: `${stats.normalDays}天` },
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
    <div className="px-5 pt-8 pb-32">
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

      {/* 统计瓦片 */}
      <div className="grid grid-cols-2 gap-3">
        {tiles.map((tile) => (
          <Card key={tile.label} className="p-3">
            <p className="text-xs text-cocoa/60">{tile.label}</p>
            <p className="mt-1 text-2xl font-bold">{tile.value}</p>
          </Card>
        ))}
      </div>

      {/* 周期明细 */}
      <Card className="mt-4">
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span>计划任务：{stats.plannedCount}</span>
          <span>完成任务：{stats.completedCount}</span>
          <span>特殊状态日：{stats.specialDays}天</span>
          <span>连续正常学习日：{stats.streak}天</span>
        </div>
        {period === 'month' && (
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <span>本月兑换：{spentInMonth ?? '…'}颗</span>
            <span>当前余额：{starBalance ?? '…'}颗</span>
            <span>历史补录：{backfillCount}次</span>
          </div>
        )}
        {period === 'day' && dayMock && (
          <p className="mt-2 text-sm">
            {DAY_STATUS_META[dayMock.status].emoji} {DAY_STATUS_META[dayMock.status].label} ·{' '}
            {dayMock.comment}
          </p>
        )}
      </Card>

      {/* 周完成趋势 */}
      {period === 'week' && (
        <Card className="mt-4">
          <p className="mb-2 text-sm font-bold">每日完成趋势（本周）</p>
          <div className="flex h-16 items-end gap-1.5">
            {weekDays.map((day, index) => {
              const ratio = day.tasks.length > 0 ? day.result.completedCount / day.tasks.length : 0
              return (
                <div key={day.dateKey} className="flex flex-1 flex-col items-center justify-end gap-1">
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

      {/* 年度趋势 */}
      <Card className="mt-4">
        <p className="mb-1 text-sm font-bold">2026 年每月获得星星</p>
        <ResponsiveContainer width="100%" height={170}>
          <BarChart data={yearTrends} margin={{ top: 16, right: 8, left: -14, bottom: 0 }} barCategoryGap="26%">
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

        <p className="mt-2 mb-1 text-sm font-bold">2026 年每月任务完成率</p>
        <ResponsiveContainer width="100%" height={170}>
          <LineChart data={yearTrends} margin={{ top: 16, right: 16, left: -14, bottom: 0 }}>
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
              </tr>
            </thead>
            <tbody>
              {yearTrends.map((point) => (
                <tr key={point.monthKey} className="border-t border-cocoa/10">
                  <td className="py-1">{point.label}</td>
                  <td className="py-1 text-right tabular-nums">{point.stars}</td>
                  <td className="py-1 text-right tabular-nums">{point.completionRate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}
