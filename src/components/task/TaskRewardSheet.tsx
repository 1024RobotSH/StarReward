import { useEffect, useState } from 'react'
import { Sheet } from '../common/Sheet'
import { REWARD_RULES } from '../../engines/rewardEngine'

/**
 * 单任务奖励调整面板（R19）：
 * 每项任务基础 2 分钟，家长可额外给 0-3 分钟奖励（完成后调整）。
 */

export type TaskRewardInfo = {
  name: string
  emoji: string
  currentExtraMinutes: number
}

type Props = {
  open: boolean
  task: TaskRewardInfo | null
  busy: boolean
  onClose: () => void
  onConfirm: (extraMinutes: number) => void
}

export function TaskRewardSheet({ open, task, busy, onClose, onConfirm }: Props) {
  const [choice, setChoice] = useState(0)

  useEffect(() => {
    if (open && task) {
      setChoice(task.currentExtraMinutes)
    }
  }, [open, task])

  return (
    <Sheet open={open && task !== null} title="调整任务奖励" onClose={onClose}>
      <p className="text-sm">
        {task?.emoji} {task?.name}：每项任务基础 {REWARD_RULES.baseTaskMinutes} 分钟，可额外奖励（最多 3 分钟）。
      </p>
      <p className="mt-3 mb-1 text-sm font-semibold">额外奖励时长</p>
      <div className="flex gap-2">
        {REWARD_RULES.taskExtraOptions.map((minutes) => (
          <button
            key={minutes}
            type="button"
            onClick={() => setChoice(minutes)}
            className={`flex-1 rounded-2xl py-3 text-sm font-bold shadow-sm ${
              choice === minutes ? 'bg-sun text-cocoa' : 'bg-white text-cocoa/60'
            }`}
          >
            +{minutes}分
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm">
        该任务合计：<span className="font-bold">{REWARD_RULES.baseTaskMinutes + choice} 分钟</span>
      </p>
      <div className="mt-4 flex gap-3">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 rounded-2xl bg-white py-3 font-bold text-cocoa/60 shadow-sm"
        >
          取消
        </button>
        <button
          type="button"
          onClick={() => onConfirm(choice)}
          disabled={busy}
          className="flex-1 rounded-2xl bg-sun py-3 font-bold text-cocoa shadow disabled:opacity-60"
        >
          保存
        </button>
      </div>
    </Sheet>
  )
}
