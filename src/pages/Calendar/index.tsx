import { useState } from 'react'
import { DAY_STATUS_META, WEEKDAY_LABELS } from '../../utils/constants'
import { buildMonthGrid, formatMonthTitle, monthKeyOf, shiftMonth } from '../../utils/calendar'
import { todayKey } from '../../utils/dateKey'
import { getMockDay } from '../../mocks/mockData'
import { DayDetailSheet } from './DayDetailSheet'

/**
 * 日历页：月历视图（PRD 9.1）。
 * 周起始为周一（决议 R2），未来日期不显示数据。
 */
export function Calendar() {
  const today = todayKey()
  const [monthKey, setMonthKey] = useState(monthKeyOf(today))
  const [selectedDate, setSelectedDate] = useState<string | null>(null)

  const grid = buildMonthGrid(monthKey)
  const isCurrentMonth = monthKey === monthKeyOf(today)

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
          const day = clickable ? getMockDay(cell.dateKey) : null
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
                  ? `${day.status !== 'normal' ? DAY_STATUS_META[day.status].emoji : ''}${day.result.starEarned === 1 ? '⭐' : ''}`
                  : ' '}
              </span>
              <span className="text-[10px] leading-none text-cocoa/50">
                {day && day.tasks.length > 0
                  ? `${day.result.completedCount}/${day.tasks.length}·${day.result.totalMinutes}分`
                  : ''}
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
      </p>

      <DayDetailSheet dateKey={selectedDate} onClose={() => setSelectedDate(null)} />
    </div>
  )
}
