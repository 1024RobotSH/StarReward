import { lazy, Suspense, useState } from 'react'
import { Calendar } from '../Calendar'

/**
 * 记录页：日历与成长统计合并（2026-11-28 修订）。
 * 顶部切换「日历 / 统计」；统计视图含图表库，按需加载。
 */

const Growth = lazy(() => import('../Growth').then((m) => ({ default: m.Growth })))

export function Journal() {
  const [view, setView] = useState<'calendar' | 'stats'>('calendar')

  return (
    <div>
      <header className="px-5 pt-8 pb-2">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">记录</h1>
          <div className="flex rounded-full bg-[#F3EBDD] p-1 shadow-[inset_0_1px_2px_rgba(120,90,50,0.05)]">
            <button
              type="button"
              onClick={() => setView('calendar')}
              className={`rounded-full px-3.5 py-1.5 text-[13px] ${
                view === 'calendar'
                  ? 'bg-white font-bold text-[#5B3E12] shadow-[0_2px_6px_rgba(120,90,50,0.12)]'
                  : 'text-muted'
              }`}
            >
              📅 日历
            </button>
            <button
              type="button"
              onClick={() => setView('stats')}
              className={`rounded-full px-3.5 py-1.5 text-[13px] ${
                view === 'stats'
                  ? 'bg-white font-bold text-[#5B3E12] shadow-[0_2px_6px_rgba(120,90,50,0.12)]'
                  : 'text-muted'
              }`}
            >
              📊 统计
            </button>
          </div>
        </div>
      </header>

      {view === 'calendar' ? (
        <Calendar />
      ) : (
        <Suspense fallback={<div className="px-5 pt-8 text-cocoa/60">加载中…</div>}>
          <Growth />
        </Suspense>
      )}
    </div>
  )
}
