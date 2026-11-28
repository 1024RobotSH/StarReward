import { useState } from 'react'
import { Sheet } from '../common/Sheet'
import type { TaskTemplateRow } from '../../database/schema'
import { REWARD_RULES } from '../../engines/rewardEngine'
import { createTemplate, deleteTemplate, updateTemplate } from '../../services/taskService'
import { TASK_CATEGORIES, TASK_EMOJIS, WEEKDAY_LABELS } from '../../utils/constants'

/**
 * 任务编辑面板（新建/编辑/删除，R18）。
 * 任务奖励 1-3 分钟（完成时默认值，单个任务最多 3 分钟）。
 */

type Props = {
  open: boolean
  /** null 表示新建（父组件用 key 保证状态重置） */
  initial: TaskTemplateRow | null
  childId: number
  onClose: () => void
}

export function TemplateFormSheet({ open, initial, childId, onClose }: Props) {
  const [name, setName] = useState(initial?.name ?? '')
  const [emoji, setEmoji] = useState(initial?.emoji ?? '📚')
  const [category, setCategory] = useState(initial?.category ?? TASK_CATEGORIES[0])
  const [rewardMinutes, setRewardMinutes] = useState(
    initial?.rewardMinutes ?? REWARD_RULES.defaultTaskExtraMinutes,
  )
  const [weekdays, setWeekdays] = useState<number[]>(
    initial?.weekdays ?? [0, 1, 2, 3, 4, 5, 6],
  )
  const [enabled, setEnabled] = useState(initial?.enabled ?? true)
  const [deleteArmed, setDeleteArmed] = useState(false)
  const [saving, setSaving] = useState(false)

  const toggleWeekday = (index: number) => {
    setWeekdays((prev) =>
      prev.includes(index)
        ? prev.filter((w) => w !== index)
        : [...prev, index].sort((a, b) => a - b),
    )
  }

  const valid = name.trim().length > 0 && weekdays.length > 0 && !saving

  const save = async () => {
    if (!valid) return
    setSaving(true)
    try {
      const input = {
        name: name.trim(),
        category,
        emoji,
        rewardMinutes,
        weekdays,
        enabled,
      }
      if (initial?.id !== undefined) {
        await updateTemplate(initial.id, input)
      } else {
        await createTemplate(childId, input)
      }
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (initial?.id === undefined || saving) return
    if (!deleteArmed) {
      setDeleteArmed(true)
      return
    }
    setSaving(true)
    try {
      await deleteTemplate(initial.id)
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} title={initial ? '编辑任务' : '新增任务'} onClose={onClose}>
      <label className="mb-1 block text-sm font-semibold">任务名称</label>
      <input
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="例如：整理床铺"
        className="w-full rounded-2xl bg-white px-4 py-3 text-cocoa shadow-sm outline-none placeholder:text-cocoa/40"
      />

      <p className="mt-3 mb-1 text-sm font-semibold">Emoji 图标</p>
      <div className="grid grid-cols-6 gap-1.5">
        {TASK_EMOJIS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setEmoji(item)}
            className={`rounded-xl py-1.5 text-xl shadow-sm ${emoji === item ? 'bg-sun/70' : 'bg-white'}`}
          >
            {item}
          </button>
        ))}
      </div>

      <p className="mt-3 mb-1 text-sm font-semibold">分类</p>
      <div className="flex gap-2">
        {TASK_CATEGORIES.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setCategory(item)}
            className={`flex-1 rounded-2xl py-2 text-sm font-bold shadow-sm ${
              category === item ? 'bg-sun text-cocoa' : 'bg-white text-cocoa/60'
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      <p className="mt-3 mb-1 text-sm font-semibold">
        额外奖励（完成时自动应用，每项任务另有基础 2 分钟）
      </p>
      <div className="flex gap-2">
        {REWARD_RULES.taskExtraOptions.map((minutes) => (
          <button
            key={minutes}
            type="button"
            onClick={() => setRewardMinutes(minutes)}
            className={`flex-1 rounded-2xl py-2 text-sm font-bold shadow-sm ${
              rewardMinutes === minutes ? 'bg-sun text-cocoa' : 'bg-white text-cocoa/60'
            }`}
          >
            +{minutes}分
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-cocoa/60">
        完成此项任务共得{' '}
        <b className="text-cocoa/80">{REWARD_RULES.baseTaskMinutes + rewardMinutes} 分钟</b>
        （基础 2 分钟 + 额外 {rewardMinutes} 分钟）
      </p>

      <p className="mt-3 mb-1 text-sm font-semibold">出现星期</p>
      <div className="flex gap-1.5">
        {WEEKDAY_LABELS.map((label, index) => (
          <button
            key={label}
            type="button"
            onClick={() => toggleWeekday(index)}
            className={`flex-1 rounded-xl py-2 text-sm font-bold shadow-sm ${
              weekdays.includes(index) ? 'bg-sun text-cocoa' : 'bg-white text-cocoa/40'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between">
        <span className="text-sm font-semibold">启用模板</span>
        <button
          type="button"
          onClick={() => setEnabled((v) => !v)}
          className={`h-7 w-12 rounded-full transition-colors ${enabled ? 'bg-sun' : 'bg-cocoa/20'}`}
          aria-pressed={enabled}
        >
          <span
            className={`block h-5 w-5 translate-y-1 rounded-full bg-white shadow transition-transform ${
              enabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      <p className="mt-3 text-xs text-cocoa/50">
        保存后当天立即同步到首页（更新今天未完成的任务）；已完成与历史任务按当时的设置保留
      </p>

      <div className="mt-4 flex gap-3">
        {initial && (
          <button
            type="button"
            onClick={() => void remove()}
            className={`flex-1 rounded-2xl py-3 font-bold shadow-sm ${
              deleteArmed ? 'bg-rose-500 text-white' : 'bg-white text-rose-600'
            }`}
          >
            {deleteArmed ? '再次点击确认删除' : '删除模板'}
          </button>
        )}
        <button
          type="button"
          onClick={() => void save()}
          disabled={!valid}
          className="flex-1 rounded-2xl bg-sun py-3 font-bold text-cocoa shadow disabled:opacity-50"
        >
          保存
        </button>
      </div>
    </Sheet>
  )
}
