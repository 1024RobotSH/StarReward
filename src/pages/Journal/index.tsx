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
          <h1 className="text-xl font-bold">记录</h1>
          <div className="flex rounded-full bg-white/80 p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setView('calendar')}
              className={`rounded-full px-4 py-1.5 text-sm font-bold ${
                view === 'calendar' ? 'bg-sun text-cocoa' : 'text-cocoa/50'
              }`}
            >
              📅 日历
            </button>
            <button
              type="button"
              onClick={() => setView('stats')}
              className={`rounded-full px-4 py-1.5 text-sm font-bold ${
                view === 'stats' ? 'bg-sun text-cocoa' : 'text-cocoa/50'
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
