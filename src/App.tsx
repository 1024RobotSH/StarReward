import { formatDateKey, todayKey } from './utils/dateKey'

/**
 * Phase 0 静态演示首页。
 * 任务与星星均为模拟数据，Phase 2 接入 rewardEngine 与 IndexedDB。
 */

type MockTask = {
  emoji: string
  name: string
  minutes: number
  done: boolean
}

const MOCK_TASKS: MockTask[] = [
  { emoji: '🛏️', name: '整理床铺', minutes: 2, done: true },
  { emoji: '📚', name: '阅读绘本', minutes: 3, done: true },
  { emoji: '🧸', name: '整理玩具', minutes: 2, done: true },
]

const NAV_ITEMS = [
  { emoji: '🏠', label: '首页' },
  { emoji: '📅', label: '日历' },
  { emoji: '📊', label: '成长' },
  { emoji: '🎁', label: '礼物' },
]

function App() {
  const today = todayKey()
  const doneCount = MOCK_TASKS.filter((task) => task.done).length
  const taskMinutes = MOCK_TASKS.filter((task) => task.done).reduce(
    (sum, task) => sum + task.minutes,
    0,
  )
  const bonusMinutes = doneCount >= 2 ? 5 : 0
  const totalMinutes = taskMinutes + bonusMinutes

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-cream text-cocoa">
      {/* 顶部区域（PRD 4.2） */}
      <header className="px-5 pt-8 pb-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">星愿</h1>
          <div className="rounded-full bg-white/70 px-4 py-1.5 text-base font-semibold shadow-sm">
            ⭐ 我的星星：12颗
          </div>
        </div>
        <p className="mt-3 text-lg">🌞 今天也要加油呀！</p>
        <p className="mt-1 text-sm text-cocoa/60">{formatDateKey(today)}</p>
      </header>

      {/* 今日任务区域 */}
      <main className="flex-1 px-5 pb-32">
        <section>
          <h2 className="mb-2 text-base font-bold">今日任务</h2>
          <div className="flex flex-col gap-3">
            {MOCK_TASKS.map((task) => (
              <div
                key={task.name}
                className={`flex items-center gap-3 rounded-3xl p-4 shadow-sm ${
                  task.done ? 'bg-softgreen/40' : 'bg-white/80'
                }`}
              >
                <span className="text-3xl">{task.emoji}</span>
                <div className="flex-1">
                  <p className="font-semibold">{task.name}</p>
                  <p className="text-sm text-cocoa/60">奖励 {task.minutes} 分钟</p>
                </div>
                {task.done ? (
                  <span className="rounded-full bg-softgreen px-4 py-2 text-sm font-bold text-green-700">
                    ✓ 已完成
                  </span>
                ) : (
                  <button
                    type="button"
                    className="rounded-full bg-sun px-6 py-2 text-sm font-bold text-cocoa shadow active:scale-95"
                  >
                    完成
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* 今日奖励区域（PRD 4.2） */}
        <section className="mt-5 rounded-3xl bg-softblue p-4 shadow-sm">
          <h2 className="mb-2 text-base font-bold">今日奖励</h2>
          <p>任务奖励：{taskMinutes}分钟</p>
          <p>额外奖励：{bonusMinutes}分钟</p>
          <p className="text-lg font-bold">今日总奖励：{totalMinutes}分钟</p>
          {totalMinutes > 10 && <p className="mt-1 text-lg">🌟 恭喜获得一颗星星！</p>}
        </section>
      </main>

      {/* 底部四栏导航（PRD 3.1） */}
      <nav className="fixed inset-x-0 bottom-0 mx-auto max-w-md border-t border-cocoa/10 bg-white/90 backdrop-blur pb-[env(safe-area-inset-bottom)]">
        <div className="flex">
          {NAV_ITEMS.map((item) => (
            <button key={item.label} type="button" className="flex-1 py-2.5 text-center">
              <div className="text-2xl">{item.emoji}</div>
              <div className="text-xs">{item.label}</div>
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}

export default App
