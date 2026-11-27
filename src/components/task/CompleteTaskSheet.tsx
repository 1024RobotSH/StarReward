import { useEffect, useState } from 'react'
import { Sheet } from '../common/Sheet'
import { REWARD_RULES } from '../../engines/rewardEngine'

/**
 * 完成任务弹窗（R18）：确认是否奖励，并选择本次奖励时长。
 * 单个任务奖励最多 3 分钟；可选「不给奖励」。
 */

export type CompleteTaskInfo = {
  name: string
  emoji: string
  rewardMinutesSnapshot: number
}

type Props = {
  open: boolean
  task: CompleteTaskInfo | null
  busy: boolean
  onClose: () => void
  onConfirm: (rewardMinutes: number) => void
}

export function CompleteTaskSheet({ open, task, busy, onClose, onConfirm }: Props) {
  const [choice, setChoice] = useState<number>(REWARD_RULES.defaultRewardMinutes)

  useEffect(() => {
    if (open && task) {
      setChoice(task.rewardMinutesSnapshot)
    }
  }, [open, task])

  return (
    <Sheet open={open && task !== null} title="完成任务" onClose={onClose}>
      <p className="text-sm">
        {task?.emoji} {task?.name} 完成啦！是否给予奖励？
      </p>
      <p className="mt-3 mb-1 text-sm font-semibold">本次奖励时长（最多 3 分钟）</p>
      <div className="flex gap-2">
        {REWARD_RULES.rewardOptions.map((minutes) => (
          <button
            key={minutes}
            type="button"
            onClick={() => setChoice(minutes)}
            className={`flex-1 rounded-2xl py-3 text-sm font-bold shadow-sm ${
              choice === minutes ? 'bg-sun text-cocoa' : 'bg-white text-cocoa/60'
            }`}
          >
            {minutes} 分钟
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setChoice(0)}
        className={`mt-2 w-full rounded-2xl py-2.5 text-sm font-bold shadow-sm ${
          choice === 0 ? 'bg-cocoa/20 text-cocoa' : 'bg-white text-cocoa/40'
        }`}
      >
        不给奖励
      </button>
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
          确认完成
        </button>
      </div>
    </Sheet>
  )
}
