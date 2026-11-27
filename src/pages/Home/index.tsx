import { useState } from 'react'
import { Card } from '../../components/common/Card'
import { Sheet } from '../../components/common/Sheet'
import { calculateDailyReward } from '../../engines/rewardEngine'
import { MOCK_STAR_SUMMARY } from '../../mocks/mockData'
import type { ChildProfile, DayStatus, MockTaskItem } from '../../types'
import { generateAutoComment } from '../../utils/autoComment'
import { DAY_STATUS_META } from '../../utils/constants'
import { formatDateKey, todayKey } from '../../utils/dateKey'

/**
 * 首页：今日任务与奖励（PRD 4.2）。
 * Phase 1 演示：任务与状态保存在组件内存中，Phase 2 接入 IndexedDB。
 */

type Props = {
  profile: ChildProfile
  onOpenSettings: () => void
}

const INITIAL_TASKS: MockTaskItem[] = [
  { emoji: '🛏️', name: '整理床铺', rewardMinutes: 2, completed: true, source: 'fixed' },
  { emoji: '📚', name: '阅读绘本', rewardMinutes: 3, completed: false, source: 'fixed' },
  { emoji: '🧸', name: '整理玩具', rewardMinutes: 2, completed: true, source: 'fixed' },
]

const TEMP_REWARD_OPTIONS = [2, 3, 4]

export function Home({ profile, onOpenSettings }: Props) {
  const [tasks, setTasks] = useState<MockTaskItem[]>(INITIAL_TASKS)
  const [todayStatus, setTodayStatus] = useState<DayStatus>('normal')
  const [celebrate, setCelebrate] = useState(false)
  const [tempSheetOpen, setTempSheetOpen] = useState(false)
  const [statusSheetOpen, setStatusSheetOpen] = useState(false)
  const [tempName, setTempName] = useState('')
  const [tempMinutes, setTempMinutes] = useState(2)

  const result = calculateDailyReward(tasks)
  const comment = generateAutoComment(result.completedCount, tasks.length, todayStatus)
  const balance =
    MOCK_STAR_SUMMARY.earnedTotal - MOCK_STAR_SUMMARY.spentTotal + MOCK_STAR_SUMMARY.manualAdjust
  const statusMeta = DAY_STATUS_META[todayStatus]

  const handleToggle = (index: number) => {
    const nextTasks = tasks.map((task, i) =>
      i === index ? { ...task, completed: !task.completed } : task,
    )
    const nextResult = calculateDailyReward(nextTasks)
    if (nextResult.starEarned === 1 && result.starEarned === 0) {
      setCelebrate(true)
      window.setTimeout(() => setCelebrate(false), 2200)
    }
    setTasks(nextTasks)
  }

  const addTempTask = () => {
    const name = tempName.trim()
    if (!name) return
    setTasks((prev) => [
      ...prev,
      { emoji: '✨', name, rewardMinutes: tempMinutes, completed: false, source: 'temp' },
    ])
    setTempName('')
    setTempSheetOpen(false)
  }

  return (
    <div className="pb-32">
      {/* 顶部区域 */}
      <header className="px-5 pt-8 pb-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">星愿</h1>
          <button
            type="button"
            onClick={onOpenSettings}
            className="rounded-full bg-white/70 px-3 py-1.5 text-lg shadow-sm"
            aria-label="家长设置"
          >
            ⚙️
          </button>
        </div>
        <div className="mt-3 inline-block rounded-full bg-white/70 px-4 py-1.5 text-base font-semibold shadow-sm">
          ⭐ 我的星星：{balance}颗
        </div>
        <p className="mt-3 text-lg">🌞 {profile.name}，今天也要加油呀！</p>
        <p className="mt-1 text-sm text-cocoa/60">{formatDateKey(todayKey())}</p>
      </header>

      <main className="px-5">
        {/* 今日任务区域 */}
        <section>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">今日任务</h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTempSheetOpen(true)}
                className="rounded-full bg-white/70 px-3 py-1 text-xs shadow-sm"
              >
                + ✨ 临时任务
              </button>
              <button
                type="button"
                onClick={() => setStatusSheetOpen(true)}
                className="rounded-full bg-white/70 px-3 py-1 text-xs shadow-sm"
              >
                {statusMeta.emoji} {statusMeta.label}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {tasks.map((task, index) => (
              <button
                key={`${task.source}-${task.name}-${index}`}
                type="button"
                onClick={() => handleToggle(index)}
                aria-pressed={task.completed}
                className={`flex items-center gap-3 rounded-3xl p-4 text-left shadow-sm transition-colors ${
                  task.completed ? 'bg-softgreen/40' : 'bg-white/80'
                }`}
              >
                <span className="text-3xl">{task.emoji}</span>
                <span className="flex-1">
                  <span className="block font-semibold">
                    {task.name}
                    {task.source === 'temp' && (
                      <span className="ml-1 rounded-full bg-softpink px-2 py-0.5 text-[10px] font-normal">
                        临时
                      </span>
                    )}
                  </span>
                  <span className="block text-sm text-cocoa/60">奖励 {task.rewardMinutes} 分钟</span>
                </span>
                {task.completed ? (
                  <span className="rounded-full bg-softgreen px-4 py-2 text-sm font-bold text-green-700">
                    ✓ 已完成
                  </span>
                ) : (
                  <span className="rounded-full bg-sun px-6 py-2 text-sm font-bold text-cocoa shadow">
                    完成
                  </span>
                )}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-cocoa/50">
            演示：点击任务卡片完成/撤销（撤销在正式版需家长确认）
          </p>
        </section>

        {/* 今日奖励区域 */}
        <section className="mt-5">
          <Card className="bg-softblue">
            <h2 className="mb-2 text-base font-bold">今日奖励</h2>
            <p>任务奖励：{result.taskMinutes}分钟</p>
            <p>额外奖励：{result.bonusMinutes}分钟</p>
            <p className="text-lg font-bold">今日总奖励：{result.totalMinutes}分钟</p>
            {result.starEarned === 1 && (
              <p className={`mt-1 text-lg ${celebrate ? 'animate-pop' : ''}`}>
                🌟 恭喜获得一颗星星！
              </p>
            )}
          </Card>
        </section>

        {/* 成长鼓励区域（自动点评） */}
        <section className="mt-5">
          <Card>
            <h2 className="mb-2 text-base font-bold">成长鼓励</h2>
            <p>{comment}</p>
            <p className="mt-2 text-xs text-cocoa/50">家长可编辑点评（Phase 4 开放）</p>
          </Card>
        </section>
      </main>

      {/* 临时任务面板 */}
      <Sheet open={tempSheetOpen} title="添加临时任务" onClose={() => setTempSheetOpen(false)}>
        <label className="mb-1 block text-sm font-semibold">任务名称</label>
        <input
          type="text"
          value={tempName}
          onChange={(e) => setTempName(e.target.value)}
          placeholder="例如：帮妈妈浇花"
          className="w-full rounded-2xl bg-white px-4 py-3 text-cocoa shadow-sm outline-none placeholder:text-cocoa/40"
        />
        <p className="mt-3 mb-1 text-sm font-semibold">奖励分钟</p>
        <div className="flex gap-2">
          {TEMP_REWARD_OPTIONS.map((minutes) => (
            <button
              key={minutes}
              type="button"
              onClick={() => setTempMinutes(minutes)}
              className={`flex-1 rounded-2xl py-3 text-sm font-bold shadow-sm ${
                tempMinutes === minutes ? 'bg-sun text-cocoa' : 'bg-white text-cocoa/60'
              }`}
            >
              {minutes} 分钟
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={addTempTask}
          className="mt-4 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow"
        >
          添加任务
        </button>
      </Sheet>

      {/* 今日特殊状态面板 */}
      <Sheet open={statusSheetOpen} title="今日状态" onClose={() => setStatusSheetOpen(false)}>
        <div className="flex flex-col gap-2">
          {(Object.keys(DAY_STATUS_META) as DayStatus[]).map((status) => {
            const meta = DAY_STATUS_META[status]
            return (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setTodayStatus(status)
                  setStatusSheetOpen(false)
                }}
                className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-left shadow-sm ${
                  todayStatus === status ? 'bg-sun/60' : 'bg-white'
                }`}
              >
                <span className="text-xl">{meta.emoji}</span>
                <span className="flex-1 font-semibold">{meta.label}</span>
                {todayStatus === status && <span className="font-bold">✓</span>}
              </button>
            )
          })}
        </div>
        <p className="mt-3 text-xs text-cocoa/50">
          状态仅影响统计口径，不影响今日任务与奖励（决议 R3/R11）
        </p>
      </Sheet>
    </div>
  )
}
