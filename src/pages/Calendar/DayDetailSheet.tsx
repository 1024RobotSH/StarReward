import { Sheet } from '../../components/common/Sheet'
import { getMockDay } from '../../mocks/mockData'
import { DAY_STATUS_META } from '../../utils/constants'
import { formatDateKey } from '../../utils/dateKey'

/**
 * 日详情面板（PRD 9.2），Phase 1 为演示数据。
 */
type Props = {
  dateKey: string | null
  onClose: () => void
}

export function DayDetailSheet({ dateKey, onClose }: Props) {
  if (!dateKey) return null
  const day = getMockDay(dateKey)
  const statusMeta = DAY_STATUS_META[day.status]

  return (
    <Sheet open={true} title={`${formatDateKey(dateKey)} 的记录`} onClose={onClose}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-white px-3 py-1 text-sm shadow-sm">
          {statusMeta.emoji} {statusMeta.label}
        </span>
        {day.isBackfilled && (
          <span className="rounded-full bg-softpink px-3 py-1 text-sm shadow-sm">📝 已补录</span>
        )}
      </div>

      <p className="mb-1 text-sm font-semibold">
        完成任务 {day.result.completedCount}/{day.tasks.length} · 未完成{' '}
        {day.tasks.length - day.result.completedCount}
      </p>

      <div className="flex flex-col gap-1.5">
        {day.tasks.map((task, index) => (
          <div
            key={`${task.name}-${index}`}
            className={`flex items-center gap-2 rounded-2xl px-3 py-2 text-sm shadow-sm ${
              task.completed ? 'bg-softgreen/50' : 'bg-white'
            }`}
          >
            <span>{task.emoji}</span>
            <span className="flex-1">{task.name}</span>
            <span className="text-cocoa/60">+{task.rewardMinutes}分</span>
            <span className={task.completed ? 'font-bold text-green-700' : 'text-cocoa/40'}>
              {task.completed ? '✓' : '—'}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-3 rounded-2xl bg-softblue p-3 text-sm">
        <p>任务奖励：{day.result.taskMinutes}分钟</p>
        <p>额外奖励：{day.result.bonusMinutes}分钟</p>
        <p className="font-bold">总奖励：{day.result.totalMinutes}分钟</p>
        <p className="mt-1">
          {day.result.starEarned === 1 ? '🌟 获得一颗星星' : '未获得星星'}
        </p>
      </div>

      {day.comment && <p className="mt-3 text-sm">{day.comment}</p>}
    </Sheet>
  )
}
