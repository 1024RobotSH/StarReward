import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Sheet } from '../../components/common/Sheet'
import { PinGateSheet } from '../../components/parent/PinGateSheet'
import { CompleteTaskSheet, type CompleteTaskInfo } from '../../components/task/CompleteTaskSheet'
import type { DailyTaskRow } from '../../database/schema'
import { REWARD_RULES } from '../../engines/rewardEngine'
import { getDailyComment, setParentComment, syncDailyComment } from '../../services/commentService'
import { hasPin, isParentUnlocked } from '../../services/pinService'
import { summarizeTasks } from '../../services/rewardService'
import {
  confirmDailyStarRevocation,
  previewUndoImpact,
  type UndoImpact,
} from '../../services/starService'
import {
  addTempTask,
  deleteTask,
  getRecordForDate,
  getTasksForDate,
  setDayBonus,
  setDayStatus,
  setTaskCompleted,
} from '../../services/taskService'
import type { DayStatus } from '../../types'
import { DAY_STATUS_META } from '../../utils/constants'
import { formatDateKey, todayKey } from '../../utils/dateKey'

/**
 * 日详情面板（PRD 9.2）：状态、任务明细、奖励、点评、补录。
 * 支持：修改完成状态、添加/删除临时任务（历史日期为补录，PRD 9.3）、
 * 修改每日状态、编辑家长点评。
 */

type Props = {
  childId?: number
  dateKey: string | null
  onClose: () => void
}

export function DayDetailSheet({ childId, dateKey, onClose }: Props) {
  const tasks = useLiveQuery(
    () => (childId !== undefined && dateKey ? getTasksForDate(childId, dateKey) : undefined),
    [childId, dateKey],
  )
  const record = useLiveQuery(
    () => (childId !== undefined && dateKey ? getRecordForDate(childId, dateKey) : undefined),
    [childId, dateKey],
  )
  const comment = useLiveQuery(
    () => (childId !== undefined && dateKey ? getDailyComment(childId, dateKey) : undefined),
    [childId, dateKey],
  )

  // 自动点评持久化必须在 liveQuery 之外执行（写库）
  useEffect(() => {
    if (childId !== undefined && dateKey) void syncDailyComment(childId, dateKey)
  }, [childId, dateKey])

  const [busy, setBusy] = useState(false)
  const [undoTask, setUndoTask] = useState<DailyTaskRow | null>(null)
  const [undoImpact, setUndoImpact] = useState<UndoImpact | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<DailyTaskRow | null>(null)
  const [deleteImpact, setDeleteImpact] = useState<UndoImpact | null>(null)
  const [addSheetOpen, setAddSheetOpen] = useState(false)
  const [statusSheetOpen, setStatusSheetOpen] = useState(false)
  const [commentSheetOpen, setCommentSheetOpen] = useState(false)
  const [tempName, setTempName] = useState('')
  const [commentText, setCommentText] = useState('')
  const [gateOpen, setGateOpen] = useState(false)
  const [dayBonusSheetOpen, setDayBonusSheetOpen] = useState(false)
  const [dayBonusCorrection, setDayBonusCorrection] = useState<number | null>(null)
  const [completeTask, setCompleteTask] = useState<CompleteTaskInfo | null>(null)
  const pendingOp = useRef<(() => void) | null>(null)
  const pendingCompleteRef = useRef<number | null>(null)

  /** 家长操作门禁：设置家长 PIN 后需验证（未设置时仅确认弹窗保护） */
  const requireParent = (op: () => void) => {
    if (hasPin() && !isParentUnlocked()) {
      pendingOp.current = op
      setGateOpen(true)
      return
    }
    op()
  }

  const handleSetDayBonus = async (minutes: number) => {
    if (busy || childId === undefined || !dateKey) return
    setBusy(true)
    try {
      const syncResult = await setDayBonus(childId, dateKey, minutes)
      setDayBonusSheetOpen(false)
      if (syncResult?.needsConfirmation) {
        setDayBonusCorrection(minutes)
      }
    } finally {
      setBusy(false)
    }
  }

  const confirmDayBonusCorrection = async () => {
    if (childId === undefined || !dateKey) return
    setBusy(true)
    try {
      await confirmDailyStarRevocation(childId, dateKey)
      setDayBonusCorrection(null)
    } finally {
      setBusy(false)
    }
  }

  if (!dateKey) return null
  if (!tasks || !childId) {
    return (
      <Sheet open={true} title="日详情" onClose={onClose}>
        <p className="text-sm text-cocoa/50">加载中…</p>
      </Sheet>
    )
  }

  const result = summarizeTasks(tasks, record?.dayBonusMinutes ?? 0)
  const isPast = dateKey < todayKey()
  const isBackfilled = record?.isBackfilled || tasks.some((t) => t.isBackfilled)
  const status = record?.dayStatus ?? 'normal'
  const statusMeta = DAY_STATUS_META[status]
  const displayComment = comment?.parentComment || comment?.autoComment || ''

  const handleToggle = (task: DailyTaskRow) => {
    if (busy) return
    if (!task.completed) {
      // R18：完成任务先确认是否奖励与奖励时长
      pendingCompleteRef.current = task.id!
      setCompleteTask({
        name: task.name,
        emoji: task.emoji,
        rewardMinutesSnapshot: task.rewardMinutesSnapshot,
      })
      return
    }
    setUndoImpact(null)
    setUndoTask(task)
    void previewUndoImpact(task.id!).then(setUndoImpact)
  }

  const confirmComplete = async (rewardMinutes: number) => {
    const taskId = pendingCompleteRef.current
    if (taskId === null || busy) return
    setBusy(true)
    try {
      await setTaskCompleted(taskId, true, rewardMinutes)
      setCompleteTask(null)
    } finally {
      setBusy(false)
    }
  }

  const confirmUndo = async () => {
    if (!undoTask) return
    setBusy(true)
    try {
      const syncResult = await setTaskCompleted(undoTask.id!, false)
      if (syncResult?.needsConfirmation) {
        await confirmDailyStarRevocation(childId, undoTask.date)
      }
      setUndoTask(null)
      setUndoImpact(null)
    } finally {
      setBusy(false)
    }
  }

  const openDelete = (task: DailyTaskRow) => {
    setDeleteImpact(null)
    setDeleteTarget(task)
    void previewUndoImpact(task.id!).then(setDeleteImpact)
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setBusy(true)
    try {
      const syncResult = await deleteTask(deleteTarget.id!)
      if (syncResult?.needsConfirmation) {
        await confirmDailyStarRevocation(childId, deleteTarget.date)
      }
      setDeleteTarget(null)
      setDeleteImpact(null)
    } finally {
      setBusy(false)
    }
  }

  const handleAddTemp = async () => {
    const name = tempName.trim()
    if (!name || busy) return
    setBusy(true)
    try {
      await addTempTask(childId, dateKey, { name })
      setTempName('')
      setAddSheetOpen(false)
    } finally {
      setBusy(false)
    }
  }

  const handleStatusChange = async (nextStatus: DayStatus) => {
    if (busy) return
    setBusy(true)
    try {
      await setDayStatus(childId, dateKey, nextStatus)
      setStatusSheetOpen(false)
    } finally {
      setBusy(false)
    }
  }

  const openCommentEdit = () => {
    setCommentText(comment?.parentComment ?? '')
    setCommentSheetOpen(true)
  }

  const saveComment = async () => {
    if (busy) return
    setBusy(true)
    try {
      await setParentComment(childId, dateKey, commentText.trim())
      setCommentSheetOpen(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={true} title={`${formatDateKey(dateKey)} 的记录`} onClose={onClose}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setStatusSheetOpen(true)}
          className="rounded-full bg-white px-3 py-1 text-sm shadow-sm"
        >
          {statusMeta.emoji} {statusMeta.label}
        </button>
        {isBackfilled && (
          <span className="rounded-full bg-softpink px-3 py-1 text-sm shadow-sm">📝 已补录</span>
        )}
        <button
          type="button"
          onClick={() => setAddSheetOpen(true)}
          className="rounded-full bg-sun/70 px-3 py-1 text-sm font-bold text-cocoa shadow-sm"
        >
          + 添加任务
        </button>
      </div>

      <p className="mb-1 text-sm font-semibold">
        完成任务 {result.completedCount}/{tasks.length} · 未完成{' '}
        {tasks.length - result.completedCount}
      </p>

      {tasks.length === 0 && (
        <p className="mb-2 text-sm text-cocoa/50">这一天还没有任务记录。点击「+ 添加任务」补录。</p>
      )}

      <div className="flex flex-col gap-1.5">
        {tasks.map((task) => (
          <div
            key={task.id}
            className={`flex items-center gap-2 rounded-2xl px-3 py-2 text-sm shadow-sm ${
              task.completed ? 'bg-softgreen/50' : 'bg-white'
            }`}
          >
            <button
              type="button"
              onClick={() => void handleToggle(task)}
              disabled={busy}
              className="flex flex-1 items-center gap-2 text-left"
            >
              <span>{task.emoji}</span>
              <span className="flex-1">
                {task.name}
                {task.source === 'temp' && (
                  <span className="ml-1 rounded-full bg-softpink px-1.5 py-0.5 text-[10px]">
                    临时
                  </span>
                )}
              </span>
              <span className="text-cocoa/60">
                {task.completed ? task.completedRewardMinutes : task.rewardMinutesSnapshot}分
              </span>
              <span className={task.completed ? 'font-bold text-green-700' : 'text-cocoa/40'}>
                {task.completed ? '✓' : '完成'}
              </span>
            </button>
            {task.source === 'temp' && (
              <button
                type="button"
                onClick={() => openDelete(task)}
                disabled={busy}
                className="rounded-full bg-white px-2 py-0.5 text-xs text-cocoa/50"
                aria-label={`删除任务 ${task.name}`}
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="mt-3 rounded-2xl bg-softblue p-3 text-sm">
        <div className="flex items-center justify-between">
          <p className="font-semibold">奖励明细</p>
          <button
            type="button"
            onClick={() => requireParent(() => setDayBonusSheetOpen(true))}
            className="rounded-full bg-white px-3 py-1 text-xs shadow-sm"
          >
            ⚡ 当天奖励
          </button>
        </div>
        <p className="mt-1">任务奖励：{result.taskMinutes}分钟</p>
        <p>多任务奖励：{result.bonusMinutes - result.dayBonusMinutes}分钟</p>
        <p>当天奖励：{result.dayBonusMinutes}分钟</p>
        <p className="font-bold">总奖励：{result.totalMinutes}分钟</p>
        <p className="mt-1">{result.starEarned === 1 ? '🌟 获得一颗星星' : '未获得星星'}</p>
      </div>

      <div className="mt-3 flex items-start gap-2">
        <p className="flex-1 text-sm">{displayComment}</p>
        <button
          type="button"
          onClick={openCommentEdit}
          className="shrink-0 rounded-full bg-white px-3 py-1 text-xs shadow-sm"
        >
          编辑点评
        </button>
      </div>

      {/* 撤销完成确认 */}
      <Sheet open={undoTask !== null} title="撤销完成" onClose={() => setUndoTask(null)}>
        <p className="text-sm">
          确定撤销「{undoTask?.name}」的完成状态吗？撤销后当日奖励会重新计算。
        </p>
        {undoImpact?.revokesStar && undoImpact.balanceAfterRevocation >= 0 && (
          <p className="mt-2 text-sm text-rose-600">
            ⚠️ 撤销后当日将不再满足获星条件，已获得的星星将被收回（余额变为{' '}
            {undoImpact.balanceAfterRevocation} 颗）。
          </p>
        )}
        {undoImpact?.revokesStar && undoImpact.balanceAfterRevocation < 0 && (
          <p className="mt-2 text-sm text-rose-600">
            ⚠️ 该星星已被兑换使用。撤销后余额将变为 {undoImpact.balanceAfterRevocation}{' '}
            颗（负余额）。点击「撤销并确认修正」表示家长已确认此修正。
          </p>
        )}
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => setUndoTask(null)}
            className="flex-1 rounded-2xl bg-white py-3 font-bold text-cocoa/60 shadow-sm"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => requireParent(() => void confirmUndo())}
            className="flex-1 rounded-2xl bg-sun py-3 font-bold text-cocoa shadow"
          >
            {undoImpact?.revokesStar && undoImpact.balanceAfterRevocation < 0
              ? '撤销并确认修正'
              : '撤销'}
          </button>
        </div>
      </Sheet>

      {/* 删除临时任务确认 */}
      <Sheet open={deleteTarget !== null} title="删除任务" onClose={() => setDeleteTarget(null)}>
        <p className="text-sm">
          确定删除任务「{deleteTarget?.name}」吗？删除后当日奖励会重新计算。
        </p>
        {deleteImpact?.revokesStar && (
          <p className="mt-2 text-sm text-rose-600">
            ⚠️ 该任务已完成且当日获星，删除后星星将被收回
            {deleteImpact.balanceAfterRevocation < 0
              ? `（余额将变为 ${deleteImpact.balanceAfterRevocation} 颗，需家长确认修正）`
              : ''}
            。
          </p>
        )}
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="flex-1 rounded-2xl bg-white py-3 font-bold text-cocoa/60 shadow-sm"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => requireParent(() => void confirmDelete())}
            className="flex-1 rounded-2xl bg-rose-500 py-3 font-bold text-white shadow"
          >
            删除
          </button>
        </div>
      </Sheet>

      {/* 补录/添加任务 */}
      <Sheet open={addSheetOpen} title={isPast ? '补录任务' : '添加临时任务'} onClose={() => setAddSheetOpen(false)}>
        <label className="mb-1 block text-sm font-semibold">任务名称</label>
        <input
          type="text"
          value={tempName}
          onChange={(e) => setTempName(e.target.value)}
          placeholder="例如：帮妈妈浇花"
          className="w-full rounded-2xl bg-white px-4 py-3 text-cocoa shadow-sm outline-none placeholder:text-cocoa/40"
        />
        <p className="mt-3 text-xs text-cocoa/50">完成时再确认奖励时长</p>
        {isPast && (
          <p className="mt-3 text-xs text-cocoa/50">该日期早于今天，将作为补录记录保存并写入操作日志</p>
        )}
        <button
          type="button"
          onClick={() => requireParent(() => void handleAddTemp())}
          disabled={busy || !tempName.trim()}
          className="mt-4 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow disabled:opacity-50"
        >
          {isPast ? '保存补录' : '添加任务'}
        </button>
      </Sheet>

      {/* 每日状态 */}
      <Sheet open={statusSheetOpen} title="每日状态" onClose={() => setStatusSheetOpen(false)}>
        <div className="flex flex-col gap-2">
          {(Object.keys(DAY_STATUS_META) as DayStatus[]).map((item) => {
            const meta = DAY_STATUS_META[item]
            return (
              <button
                key={item}
                type="button"
                onClick={() => requireParent(() => void handleStatusChange(item))}
                className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-left shadow-sm ${
                  status === item ? 'bg-sun/60' : 'bg-white'
                }`}
              >
                <span className="text-xl">{meta.emoji}</span>
                <span className="flex-1 font-semibold">{meta.label}</span>
                {status === item && <span className="font-bold">✓</span>}
              </button>
            )
          })}
        </div>
        <p className="mt-3 text-xs text-cocoa/50">状态仅影响统计口径，不删除任务、不撤销奖励</p>
      </Sheet>

      {/* 当天奖励设置（R17） */}
      <Sheet
        open={dayBonusSheetOpen}
        title="当天整体奖励"
        onClose={() => setDayBonusSheetOpen(false)}
      >
        <p className="text-sm text-cocoa/60">
          为这一天设置一份整体奖励，不计入单项任务；当天至少完成 1 项任务时计入总时长。
        </p>
        <div className="mt-3 flex gap-2">
          {REWARD_RULES.dayBonusOptions.map((minutes) => (
            <button
              key={minutes}
              type="button"
              onClick={() => void handleSetDayBonus(minutes)}
              disabled={busy}
              className={`flex-1 rounded-2xl py-3 text-sm font-bold shadow-sm disabled:opacity-60 ${
                (record?.dayBonusMinutes ?? 0) === minutes ? 'bg-sun text-cocoa' : 'bg-white text-cocoa/60'
              }`}
            >
              {minutes === 0 ? '无' : `+${minutes}分`}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-cocoa/50">
          当前：{(record?.dayBonusMinutes ?? 0) === 0 ? '无当天奖励' : `${record?.dayBonusMinutes} 分钟`}
        </p>
      </Sheet>

      {/* 当天奖励修正确认（星星已被使用时） */}
      <Sheet
        open={dayBonusCorrection !== null}
        title="确认星星修正"
        onClose={() => setDayBonusCorrection(null)}
      >
        <p className="text-sm text-rose-600">
          ⚠️ 调低当天奖励后，这一天将不再满足获星条件，但该星星已被兑换使用，修正后余额可能为负。
          点击「确认修正」表示家长已确认。
        </p>
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => setDayBonusCorrection(null)}
            className="flex-1 rounded-2xl bg-white py-3 font-bold text-cocoa/60 shadow-sm"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => void confirmDayBonusCorrection()}
            className="flex-1 rounded-2xl bg-sun py-3 font-bold text-cocoa shadow"
          >
            确认修正
          </button>
        </div>
      </Sheet>

      {/* 编辑家长点评 */}
      <Sheet open={commentSheetOpen} title="编辑家长点评" onClose={() => setCommentSheetOpen(false)}>
        <textarea
          value={commentText}
          onChange={(e) => setCommentText(e.target.value)}
          rows={4}
          placeholder="写给孩子的话…"
          className="w-full rounded-2xl bg-white px-4 py-3 text-cocoa shadow-sm outline-none placeholder:text-cocoa/40"
        />
        <button
          type="button"
          onClick={() => requireParent(() => void saveComment())}
          disabled={busy}
          className="mt-4 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow disabled:opacity-60"
        >
          保存点评
        </button>
      </Sheet>

      {/* 完成任务：确认是否奖励与奖励时长（R18） */}
      <CompleteTaskSheet
        open={completeTask !== null}
        task={completeTask}
        busy={busy}
        onClose={() => setCompleteTask(null)}
        onConfirm={(rewardMinutes) => void confirmComplete(rewardMinutes)}
      />

      {/* 家长 PIN 门禁（PRD 14.2） */}
      <PinGateSheet
        open={gateOpen}
        title="家长确认"
        onSuccess={() => {
          setGateOpen(false)
          const op = pendingOp.current
          pendingOp.current = null
          if (op) op()
        }}
        onClose={() => {
          setGateOpen(false)
          pendingOp.current = null
        }}
      />
    </Sheet>
  )
}
