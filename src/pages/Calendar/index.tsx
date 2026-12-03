import dayjs from 'dayjs'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../../database/db'
import { getMonthOverview } from '../../services/statisticsService'
import { DAY_STATUS_META, WEEKDAY_LABELS } from '../../utils/constants'
import { buildMonthGrid, formatMonthTitle, monthKeyOf, shiftMonth } from '../../utils/calendar'
import { todayKey } from '../../utils/dateKey'
import { DayDetailSheet } from './DayDetailSheet'

/**
 * 日历页：月历视图（PRD 9.1），真实数据。
 * 周起始为周一（R2）；日期格显示 分钟数 / ⭐ / 状态 Emoji / 补录（UI 设计稿 02）；
 * 点选日期后显示「选中日详情」卡，再进入详情补录。
 */
export function Calendar() {
  const today = todayKey()
  const [monthKey, setMonthKey] = useState(monthKeyOf(today))
  const [selectedDate, setSelectedDate] = useState<string | null>(today)
  const [detailOpen, setDetailOpen] = useState(false)
  const child = useLiveQuery(() => db.childProfiles.toCollection().first(), [])
  const overview = useLiveQuery(
    () => (child ? getMonthOverview(child.id!, monthKey) : undefined),
    [child?.id, monthKey],
  )

  const grid = buildMonthGrid(monthKey)
  const isCurrentMonth = monthKey === monthKeyOf(today)
  const byDate = new Map((overview ?? []).map((item) => [item.dateKey, item]))
  // 总览包含网格补齐的前后月日期，本月星星只统计当前月
  const monthStars = (overview ?? [])
    .filter((item) => item.dateKey.startsWith(monthKey))
    .reduce((sum, item) => sum + item.starEarned, 0)

  const selectedDay = selectedDate ? byDate.get(selectedDate) : undefined
  const selectedIsToday = selectedDate === today
  const selectedWeekday = selectedDate
    ? `星期${WEEKDAY_LABELS[(dayjs.utc(selectedDate).day() + 6) % 7]}`
    : ''

  /** 日期格副行：分钟数+⭐ / 状态 Emoji / 补录 / 今天 / 未来 */
  const cellSub = (hasData: boolean, status: string, earnedMinutes: number, starEarned: number, isFuture: boolean, isToday: boolean): string => {
    if (hasData) {
      if (status !== 'normal') return DAY_STATUS_META[status as keyof typeof DAY_STATUS_META].emoji
      return `${earnedMinutes}′${starEarned === 1 ? ' ⭐' : ''}`
    }
    if (isFuture) return '—'
    if (isToday) return '今天'
    return '✎ 补录'
  }

  return (
    <div className="px-5 pt-2 pb-32">
      <header className="mb-3">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMonthKey(shiftMonth(monthKey, -1))}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-lg shadow-[0_4px_12px_rgba(133,99,48,0.06)]"
            aria-label="上个月"
          >
            ‹
          </button>
          <div className="flex items-baseline gap-2">
            <b className="text-lg">{formatMonthTitle(monthKey)}</b>
            <span className="rounded-full bg-sun-soft px-2.5 py-1 text-[11px] font-bold text-[#8A6412]">
              本月 ⭐ {monthStars}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMonthKey(shiftMonth(monthKey, 1))}
            disabled={isCurrentMonth}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-lg shadow-[0_4px_12px_rgba(133,99,48,0.06)] disabled:opacity-30"
            aria-label="下个月"
          >
            ›
          </button>
        </div>
      </header>

      <div className="card-surface rounded-[22px] border border-line bg-white p-3.5 shadow-[0_4px_12px_rgba(133,99,48,0.06)]">
        <div className="grid grid-cols-7 text-center text-[11px] text-muted">
          {WEEKDAY_LABELS.map((label) => (
            <div key={label} className="pb-1">
              {label}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-0.5">
          {grid.map((cell) => {
            const isToday = cell.dateKey === today
            const isFuture = cell.dateKey > today
            const clickable = cell.inCurrentMonth && !isFuture
            const day = byDate.get(cell.dateKey)
            const sub = cellSub(
              Boolean(day),
              day?.status ?? 'normal',
              day?.earnedMinutes ?? 0,
              day?.starEarned ?? 0,
              isFuture,
              isToday,
            )
            const hasAmber = day && day.status === 'normal'
            const inner = (
              <>
                <span
                  className={`text-[15px] font-bold leading-none ${
                    isToday
                      ? 'flex h-7 w-7 items-center justify-center rounded-full bg-sun text-white shadow-[0_4px_10px_rgba(230,170,50,0.35)]'
                      : ''
                  }`}
                >
                  {cell.dayOfMonth}
                </span>
                <span
                  className={`text-[9px] leading-none ${
                    hasAmber ? 'font-semibold text-[#8A6412]' : 'text-muted'
                  }`}
                >
                  {sub}
                </span>
              </>
            )
            return clickable ? (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() => setSelectedDate(cell.dateKey)}
                className={`flex h-[52px] flex-col items-center justify-center gap-1 rounded-2xl ${
                  selectedDate === cell.dateKey
                    ? 'bg-sun-soft ring-2 ring-sun/60 ring-inset'
                    : 'active:bg-sun/30'
                }`}
              >
                {inner}
              </button>
            ) : (
              <div
                key={cell.dateKey}
                className={`flex h-[52px] flex-col items-center justify-center gap-1 rounded-2xl ${
                  cell.inCurrentMonth ? 'opacity-40' : day ? 'opacity-60' : 'opacity-25'
                }`}
              >
                {inner}
              </div>
            )
          })}
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-dashed border-line pt-2.5">
          {[
            ['📗', '正常'],
            ['😴', '休息'],
            ['🤒', '生病'],
            ['✈️', '外出'],
            ['⭐', '获星'],
            ['✎', '补录'],
          ].map(([emoji, label]) => (
            <span
              key={label}
              className="rounded-full bg-[#FBF6ED] px-2 py-0.5 text-[10px] font-semibold text-cocoa/70"
            >
              {emoji} {label}
            </span>
          ))}
        </div>
      </div>

      {/* 选中日详情卡（设计稿 02）：状态、任务数、分钟、获星 + 详情入口 */}
      {selectedDate && (
        <div className="card-surface mt-3 rounded-[22px] border border-line bg-white p-3.5 shadow-[0_4px_12px_rgba(133,99,48,0.06)]">
          <div className="flex items-center justify-between">
            <b className="text-[15px]">
              {dayjs.utc(selectedDate).format('M月D日')} · {selectedWeekday}
            </b>
            {selectedIsToday && (
              <span className="rounded-full bg-sun-soft px-2 py-0.5 text-[11px] font-bold text-[#8A6412]">
                今日
              </span>
            )}
          </div>
          {selectedDay ? (
            <>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                    selectedDay.starEarned === 1
                      ? 'bg-sun-soft text-[#8A6412]'
                      : 'bg-[#FBF6ED] text-cocoa/70'
                  }`}
                >
                  {selectedDay.starEarned === 1 ? '⭐ 已获星' : '未获星'}
                </span>
                <span className="rounded-lg bg-[#FBF6ED] px-2 py-1 text-[11px] font-semibold text-cocoa/70">
                  {DAY_STATUS_META[selectedDay.status].emoji} {DAY_STATUS_META[selectedDay.status].label}
                </span>
                <span className="rounded-lg bg-[#FBF6ED] px-2 py-1 text-[11px] font-semibold text-cocoa/70">
                  {selectedDay.completedCount}/{selectedDay.plannedCount} 任务
                </span>
                <span className="rounded-lg bg-[#FBF6ED] px-2 py-1 text-[11px] font-semibold text-cocoa/70">
                  {selectedDay.earnedMinutes} 分钟
                </span>
              </div>
              {/* 单日指标（去重方案：日统计折叠进日历日详情） */}
              <div className="mt-2 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-[#FBF6ED] px-2 py-2 text-center">
                  <span className="block text-[10px] text-muted">完成率</span>
                  <b className="text-xl leading-tight font-black text-coral">
                    {selectedDay.plannedCount > 0
                      ? `${Math.round((selectedDay.completedCount / selectedDay.plannedCount) * 100)}%`
                      : '—'}
                  </b>
                </div>
                <div className="rounded-xl bg-[#FBF6ED] px-2 py-2 text-center">
                  <span className="block text-[10px] text-muted">任务奖励</span>
                  <b className="text-xl leading-tight font-black text-mint">{selectedDay.earnedMinutes}′</b>
                </div>
              </div>
            </>
          ) : (
            <p className="mt-2 text-xs text-muted">
              {selectedIsToday ? '今天还没有记录，完成任务后会自动生成' : '这一天还没有记录，可补录任务'}
            </p>
          )}
          <button
            type="button"
            onClick={() => setDetailOpen(true)}
            className="mt-2.5 w-full rounded-full border-[1.5px] border-sun bg-white py-2 text-[13px] font-bold text-[#8A6412]"
          >
            查看任务明细 · 补录任务 →
          </button>
        </div>
      )}
      <p className="mt-2 text-center text-[11px] text-muted">点按任意日期查看详情或补录</p>

      <DayDetailSheet
        childId={child?.id}
        dateKey={detailOpen ? selectedDate : null}
        onClose={() => setDetailOpen(false)}
      />
    </div>
  )
}
