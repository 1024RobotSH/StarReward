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
 * 周起始为周一（R2）；任意历史日期可点击进入详情补录（PRD 9.3）。
 */
export function Calendar() {
  const today = todayKey()
  const [monthKey, setMonthKey] = useState(monthKeyOf(today))
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const child = useLiveQuery(() => db.childProfiles.toCollection().first(), [])
  const overview = useLiveQuery(
    () => (child ? getMonthOverview(child.id!, monthKey) : undefined),
    [child?.id, monthKey],
  )

  const grid = buildMonthGrid(monthKey)
  const isCurrentMonth = monthKey === monthKeyOf(today)
  const byDate = new Map((overview ?? []).map((item) => [item.dateKey, item]))

  return (
    <div className="px-5 pt-8 pb-32">
      <header className="mb-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMonthKey(shiftMonth(monthKey, -1))}
            className="rounded-full bg-white/80 px-4 py-2 text-lg shadow-sm"
            aria-label="上个月"
          >
            ‹
          </button>
          <h1 className="text-xl font-bold">{formatMonthTitle(monthKey)}</h1>
          <button
            type="button"
            onClick={() => setMonthKey(shiftMonth(monthKey, 1))}
            disabled={isCurrentMonth}
            className="rounded-full bg-white/80 px-4 py-2 text-lg shadow-sm disabled:opacity-30"
            aria-label="下个月"
          >
            ›
          </button>
        </div>
      </header>

      <div className="grid grid-cols-7 gap-1">
        {WEEKDAY_LABELS.map((label) => (
          <div key={label} className="py-1 text-center text-xs text-cocoa/50">
            周{label}
          </div>
        ))}
        {grid.map((cell) => {
          const isToday = cell.dateKey === today
          const isFuture = cell.dateKey > today
          const clickable = cell.inCurrentMonth && !isFuture
          const day = byDate.get(cell.dateKey)
          const inner = (
            <>
              <span
                className={`text-sm leading-tight ${
                  isToday ? 'flex h-6 w-6 items-center justify-center rounded-full bg-sun font-bold' : ''
                }`}
              >
                {cell.dayOfMonth}
              </span>
              <span className="text-[11px] leading-none">
                {day
                  ? `${day.status !== 'normal' ? DAY_STATUS_META[day.status].emoji : ''}${day.starEarned === 1 ? '⭐' : ''}`
                  : ' '}
              </span>
              <span className="text-[10px] leading-none text-cocoa/50">
                {day
                  ? `${day.completedCount}/${day.plannedCount}·${day.totalMinutes}分`
                  : isFuture
                    ? ''
                    : '补录'}
              </span>
            </>
          )
          return clickable ? (
            <button
              key={cell.dateKey}
              type="button"
              onClick={() => setSelectedDate(cell.dateKey)}
              className="flex flex-col items-center gap-1 rounded-xl py-2 active:bg-sun/30"
            >
              {inner}
            </button>
          ) : (
            <div
              key={cell.dateKey}
              className={`flex flex-col items-center gap-1 rounded-xl py-2 ${
                cell.inCurrentMonth ? 'opacity-40' : 'opacity-25'
              }`}
            >
              {inner}
            </div>
          )
        })}
      </div>

      <p className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-xs text-cocoa/60">
        <span>📚 正常</span>
        <span>😴 休息</span>
        <span>🩹 生病</span>
        <span>✈️ 外出</span>
        <span>📌 特殊</span>
        <span>⭐ 获星</span>
        <span>✍️ 补录</span>
      </p>
      <p className="mt-2 text-xs text-cocoa/50">
        点击任意历史日期可查看详情并补录任务（PRD 9.3）
      </p>

      <DayDetailSheet
        childId={child?.id}
        dateKey={selectedDate}
        onClose={() => setSelectedDate(null)}
      />
    </div>
  )
}
