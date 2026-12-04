import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { PinGateSheet } from '../../components/parent/PinGateSheet'
import { Sheet } from '../../components/common/Sheet'
import { TaskRewardSheet, type TaskRewardInfo } from '../../components/task/TaskRewardSheet'
import { useChild } from '../../contexts/ChildProfileContext'
import { db } from '../../database/db'
import type { DailyTaskRow } from '../../database/schema'
import { REWARD_RULES } from '../../engines/rewardEngine'
import { usePinGate } from '../../hooks/usePinGate'
import { HomeCommentSection } from './components/HomeCommentSection'
import { HomeHero } from './components/HomeHero'
import { HomeRewardBreakdown } from './components/HomeRewardBreakdown'
import { HomeTaskList, type HomeTaskActions } from './components/HomeTaskList'
import { getDailyComment, setParentComment, syncDailyComment } from '../../services/commentService'
import { applyCarryoverToRaw, summarizeTasks } from '../../services/rewardService'
import {
  confirmDailyStarRevocation,
  getStarBalance,
  previewUndoImpact,
  type UndoImpact,
} from '../../services/starService'
import {
  addTempTask,
  getRecordForDate,
  getTasksForDate,
  setDayBonus,
  setDayStatus,
  setTaskStatus,
} from '../../services/taskService'
import type { DayStatus } from '../../types'
import { DAY_STATUS_META, WEEKDAY_LABELS } from '../../utils/constants'
import { formatDateKey, todayKey } from '../../utils/dateKey'
import dayjs from 'dayjs'

/**
 * 首页：编排 Hero / 任务列表 / 奖励拆解 / 成长鼓励四个子组件，
 * 并托管所有 Sheet（撤销/临时任务/点评编辑/状态/当天奖励/奖励调整/PIN 门禁）的状态。
 *
 * 奖励由 rewardEngine 从任务当前状态推导，不随点击次数累计（PRD 6.4）。
 */

/** 日期键 → 「星期X」（周一为一周开始，R2） */
function weekdayLabelOf(key: string): string {
  return `星期${WEEKDAY_LABELS[(dayjs.utc(key).day() + 6) % 7]}`
}

export function Home() {
  const today = useMemo(() => todayKey(), [])
  const localChild = useLiveQuery(() => db.childProfiles.toCollection().first(), [])
  // 优先从全局 Context 消费（减少 IndexedDB 查询），fallback 到本地查询
  const contextChild = useChild()
  const effectiveChild = contextChild ?? localChild

  const tasks = useLiveQuery(
    () => (effectiveChild ? getTasksForDate(effectiveChild.id!, today) : undefined),
    [effectiveChild?.id, today],
  )
  const record = useLiveQuery(
    () => (effectiveChild ? getRecordForDate(effectiveChild.id!, today) : undefined),
    [effectiveChild?.id, today],
  )
  const balance = useLiveQuery(
    () => (effectiveChild ? getStarBalance(effectiveChild.id!) : undefined),
    [effectiveChild?.id],
  )
  const commentRow = useLiveQuery(
    () => (effectiveChild ? getDailyComment(effectiveChild.id!, today) : undefined),
    [effectiveChild?.id, today],
  )

  // 自动点评持久化必须在 liveQuery 之外执行（写库）
  useEffect(() => {
    if (effectiveChild) void syncDailyComment(effectiveChild.id!, today)
  }, [effectiveChild, today])

  // ---- 状态 ----
  const [celebrate, setCelebrate] = useState(false)
  const [busy, setBusy] = useState(false)
  const [undoTask, setUndoTask] = useState<DailyTaskRow | null>(null)
  const [undoImpact, setUndoImpact] = useState<UndoImpact | null>(null)
  const [tempSheetOpen, setTempSheetOpen] = useState(false)
  const [statusSheetOpen, setStatusSheetOpen] = useState(false)
  const [commentSheetOpen, setCommentSheetOpen] = useState(false)
  const [tempName, setTempName] = useState('')
  const [commentText, setCommentText] = useState('')
  const [dayBonusSheetOpen, setDayBonusSheetOpen] = useState(false)
  const [dayBonusDraft, setDayBonusDraft] = useState(0)
  const [dayBonusCorrection, setDayBonusCorrection] = useState<number | null>(null)
  const [rewardTask, setRewardTask] = useState<TaskRewardInfo | null>(null)
  const pendingRewardRef = useRef<number | null>(null)
  const { gateOpen: pinGateOpen, closeGate: closePinGate, requireParent, runPendingOp } = usePinGate()

  // ---- 派生数据 ----
  const status = record?.dayStatus ?? 'normal'
  const rawResult = tasks ? summarizeTasks(tasks, record?.dayBonusMinutes ?? 0) : null
  // 展示口径与汇总一致：原始奖励 + 昨日结转，按每日上限封顶（R28）
  const carryover = rawResult
    ? applyCarryoverToRaw(rawResult, record?.carryoverFromPrev ?? 0)
    : null
  const result = rawResult && carryover
    ? {
        ...rawResult,
        totalMinutes: carryover.cappedTotalMinutes,
        starEarned: carryover.starEarned,
      }
    : null
  // 卡片「今日总奖励」展示各行之和（含结转），上限提示单独说明实际计入值
  const displayTotalMinutes =
    (rawResult?.totalMinutes ?? 0) + (carryover?.carryoverFromPrev ?? 0)
  const displayComment = commentRow?.parentComment || commentRow?.autoComment || ''
  const statusMeta = DAY_STATUS_META[status]

  const activeCount = tasks ? tasks.filter((t) => t.status !== 'cancelled').length : 0
  const completedCount = result?.completedCount ?? 0
  const minutesToStar = Math.max(0, 10 - (result?.totalMinutes ?? 0))

  // ---- 业务操作 ----

  const openUndoSheet = (task: DailyTaskRow) => {
    setUndoImpact(null)
    setUndoTask(task)
    void previewUndoImpact(task.id!).then(setUndoImpact)
  }

  const openRewardSheet = (task: DailyTaskRow) => {
    pendingRewardRef.current = task.id!
    setRewardTask({
      name: task.name,
      emoji: task.emoji,
      currentExtraMinutes: task.completedExtraMinutes ?? task.rewardMinutesSnapshot,
    })
  }

  /** 触发获星庆祝动画 */
  const triggerCelebrate = () => {
    setCelebrate(true)
    window.setTimeout(() => setCelebrate(false), 2200)
  }

  const handleComplete = async (task: DailyTaskRow) => {
    if (busy) return
    setBusy(true)
    try {
      const syncResult = await setTaskStatus(task.id!, 'done')
      if (syncResult?.state === 'earned') triggerCelebrate()
    } finally {
      setBusy(false)
    }
  }

  const handleCancel = async (task: DailyTaskRow) => {
    if (busy) return
    setBusy(true)
    try {
      await setTaskStatus(task.id!, 'cancelled')
    } finally {
      setBusy(false)
    }
  }

  const handleRestore = async (task: DailyTaskRow) => {
    if (busy) return
    setBusy(true)
    try {
      await setTaskStatus(task.id!, 'pending')
    } finally {
      setBusy(false)
    }
  }

  const confirmReward = async (extraMinutes: number) => {
    const taskId = pendingRewardRef.current
    if (taskId === null || busy) return
    setBusy(true)
    try {
      const syncResult = await setTaskStatus(taskId, 'done', extraMinutes)
      setRewardTask(null)
      if (syncResult?.state === 'earned') triggerCelebrate()
    } finally {
      setBusy(false)
    }
  }

  const handleSetDayBonus = async (minutes: number) => {
    if (!effectiveChild || busy) return
    setBusy(true)
    try {
      const syncResult = await setDayBonus(effectiveChild.id!, today, minutes)
      setDayBonusSheetOpen(false)
      if (syncResult?.state === 'earned') triggerCelebrate()
      if (syncResult?.needsConfirmation) setDayBonusCorrection(minutes)
    } finally {
      setBusy(false)
    }
  }

  const confirmDayBonusCorrection = async () => {
    if (!effectiveChild) return
    setBusy(true)
    try {
      await confirmDailyStarRevocation(effectiveChild.id!, today)
      setDayBonusCorrection(null)
    } finally {
      setBusy(false)
    }
  }

  const confirmUndo = async () => {
    if (!undoTask || !effectiveChild) return
    setBusy(true)
    try {
      const syncResult = await setTaskStatus(undoTask.id!, 'pending')
      if (syncResult?.needsConfirmation) {
        await confirmDailyStarRevocation(effectiveChild.id!, today)
      }
      setUndoTask(null)
      setUndoImpact(null)
    } finally {
      setBusy(false)
    }
  }

  const handleAddTemp = async () => {
    const name = tempName.trim()
    if (!name || !effectiveChild || busy) return
    setBusy(true)
    try {
      await addTempTask(effectiveChild.id!, today, { name })
      setTempName('')
      setTempSheetOpen(false)
    } finally {
      setBusy(false)
    }
  }

  const handleStatusChange = async (nextStatus: DayStatus) => {
    if (!effectiveChild || busy) return
    setBusy(true)
    try {
      await setDayStatus(effectiveChild.id!, today, nextStatus)
      setStatusSheetOpen(false)
    } finally {
      setBusy(false)
    }
  }

  const openCommentEdit = () => {
    setCommentText(commentRow?.parentComment ?? '')
    setCommentSheetOpen(true)
  }

  const saveComment = async () => {
    if (!effectiveChild || busy) return
    setBusy(true)
    try {
      await setParentComment(effectiveChild.id!, today, commentText.trim())
      setCommentSheetOpen(false)
    } finally {
      setBusy(false)
    }
  }

  const taskActions: HomeTaskActions = {
    busy,
    onComplete: handleComplete,
    onCancel: handleCancel,
    onRestore: handleRestore,
    onOpenRewardSheet: openRewardSheet,
    onOpenUndo: openUndoSheet,
    requireParent,
    onAddTempClick: () => setTempSheetOpen(true),
  }

  return (
    <div className="pb-32 px-5">
      {/* Hero（标题 + 星星余额 + 进度环 + 今日奖励 + 获星进度条） */}
      <HomeHero
        dateLabel={formatDateKey(today)}
        weekdayLabel={weekdayLabelOf(today)}
        balance={balance}
        childName={effectiveChild?.name}
        activeCount={activeCount}
        completedCount={completedCount}
        result={result}
        displayTotalMinutes={displayTotalMinutes}
        minutesToStar={minutesToStar}
        celebrate={celebrate}
      />

      <main>
        {/* 今日任务列表 */}
        <HomeTaskList
          tasks={tasks}
          completedCount={completedCount}
          activeCount={activeCount}
          statusLabel={statusMeta.label}
          statusEmoji={statusMeta.emoji}
          actions={taskActions}
        />

        {/* 今日奖励（三分类：基础 / 任务 / 当天奖励） */}
        <HomeRewardBreakdown
          result={result}
          displayTotalMinutes={displayTotalMinutes}
          carryoverFromPrev={carryover?.carryoverFromPrev ?? 0}
          carryoverToNext={carryover?.carryoverToNext ?? 0}
          statusLabel={statusMeta.label}
          statusEmoji={statusMeta.emoji}
          onOpenStatusSheet={() => setStatusSheetOpen(true)}
          onOpenDayBonusSheet={() =>
            requireParent(() => {
              setDayBonusDraft(record?.dayBonusMinutes ?? 0)
              setDayBonusSheetOpen(true)
            })
          }
          onCelebrate={celebrate}
        />

        {/* 成长鼓励（自动点评 + 家长编辑） */}
        <HomeCommentSection displayComment={displayComment} onEdit={openCommentEdit} />
      </main>

      {/* --- 所有 Sheet 保留在 Home 中（状态与 Sheet 强耦合） --- */}

      {/* 撤销完成确认（含星星影响预览，PRD 7.6） */}
      <Sheet open={undoTask !== null} title="撤销完成" onClose={() => setUndoTask(null)}>
        <p className="text-sm">
          确定撤销「{undoTask?.name}」的完成状态吗？撤销后今日奖励会重新计算。
        </p>
        {undoImpact?.revokesStar && undoImpact.balanceAfterRevocation >= 0 && (
          <p className="mt-2 text-sm text-rose-600">
            ⚠️ 撤销后今日将不再满足获星条件，已获得的星星将被收回（余额变为{' '}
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
            className="flex-1 rounded-full bg-white py-3 font-bold text-cocoa/60 shadow-sm"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => void confirmUndo()}
            className="flex-1 rounded-full bg-sun py-3 font-bold text-[#5B3E12] shadow-[0_3px_0_#E3A52E]"
          >
            {undoImpact?.revokesStar && undoImpact.balanceAfterRevocation < 0
              ? '撤销并确认修正'
              : '撤销'}
          </button>
        </div>
      </Sheet>

      {/* 临时任务面板 */}
      <Sheet open={tempSheetOpen} title="添加临时任务" onClose={() => setTempSheetOpen(false)}>
        <label className="mb-1 block text-sm font-semibold">任务名称</label>
        <input
          type="text"
          value={tempName}
          onChange={(e) => setTempName(e.target.value)}
          placeholder="例如：帮妈妈浇花"
          className="w-full rounded-2xl border border-line bg-white px-4 py-3 text-cocoa shadow-sm outline-none placeholder:text-cocoa/40"
        />
        <p className="mt-3 text-xs text-cocoa/50">完成时再确认奖励时长</p>
        <button
          type="button"
          onClick={() => void handleAddTemp()}
          disabled={busy || !tempName.trim()}
          className="mt-4 w-full rounded-full bg-sun py-3 font-bold text-[#5B3E12] shadow-[0_3px_0_#E3A52E] disabled:opacity-50"
        >
          添加任务
        </button>
      </Sheet>

      {/* 编辑家长点评 */}
      <Sheet open={commentSheetOpen} title="编辑家长点评" onClose={() => setCommentSheetOpen(false)}>
        <textarea
          value={commentText}
          onChange={(e) => setCommentText(e.target.value)}
          rows={4}
          placeholder="写给孩子的话…"
          className="w-full rounded-2xl border border-line bg-white px-4 py-3 text-cocoa shadow-sm outline-none placeholder:text-cocoa/40"
        />
        <button
          type="button"
          onClick={() => void saveComment()}
          disabled={busy}
          className="mt-4 w-full rounded-full bg-sun py-3 font-bold text-[#5B3E12] shadow-[0_3px_0_#E3A52E] disabled:opacity-50"
        >
          保存点评
        </button>
      </Sheet>

      {/* 今日特殊状态面板 */}
      <Sheet open={statusSheetOpen} title="今日状态" onClose={() => setStatusSheetOpen(false)}>
        <div className="flex flex-col gap-2">
          {(Object.keys(DAY_STATUS_META) as DayStatus[]).map((item) => {
            const meta = DAY_STATUS_META[item]
            return (
              <button
                key={item}
                type="button"
                onClick={() => void handleStatusChange(item)}
                className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-left shadow-sm ${
                  status === item ? 'border-sun bg-sun-soft' : 'border-line bg-white'
                }`}
              >
                <span className="text-xl">{meta.emoji}</span>
                <span className="flex-1 font-semibold">{meta.label}</span>
                {status === item && <span className="font-bold">✓</span>}
              </button>
            )
          })}
        </div>
        <p className="mt-3 text-xs text-cocoa/50">状态仅影响统计口径，不影响今日任务与奖励</p>
      </Sheet>

      {/* 当天奖励设置（R17） */}
      <Sheet
        open={dayBonusSheetOpen}
        title="当天整体奖励"
        onClose={() => setDayBonusSheetOpen(false)}
      >
        <p className="text-sm text-cocoa/60">
          为今天设置一份整体奖励，不计入单项任务；当天至少完成 1 项任务时计入总时长。
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {REWARD_RULES.dayBonusOptions.map((minutes) => (
            <button
              key={minutes}
              type="button"
              onClick={() => setDayBonusDraft(minutes)}
              disabled={busy}
              className={`rounded-2xl border py-3 text-sm font-bold shadow-sm disabled:opacity-60 ${
                dayBonusDraft === minutes
                  ? 'border-sun bg-sun text-[#5B3E12]'
                  : 'border-line bg-white text-cocoa/60'
              }`}
            >
              {minutes} 分钟
            </button>
          ))}
        </div>
        {dayBonusDraft > 0 && completedCount === 0 && (
          <p className="mt-3 rounded-2xl bg-[#FFF6E3] px-3 py-2 text-xs font-semibold text-[#8A6412]">
            今天还没有完成任务，这 {dayBonusDraft} 分钟会在完成至少 1 项任务后计入。
          </p>
        )}
        <button
          type="button"
          onClick={() => void handleSetDayBonus(dayBonusDraft)}
          disabled={busy || dayBonusDraft === (record?.dayBonusMinutes ?? 0)}
          className="mt-4 w-full rounded-full bg-sun py-3 font-bold text-[#5B3E12] shadow-[0_3px_0_#E3A52E] disabled:opacity-50"
        >
          {dayBonusDraft === (record?.dayBonusMinutes ?? 0) ? '已是当前设置' : '确认设置'}
        </button>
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
          ⚠️ 调低当天奖励后，今日将不再满足获星条件，但该星星已被兑换使用，修正后余额可能为负。
          点击「确认修正」表示家长已确认。
        </p>
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => setDayBonusCorrection(null)}
            className="flex-1 rounded-full bg-white py-3 font-bold text-cocoa/60 shadow-sm"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => void confirmDayBonusCorrection()}
            className="flex-1 rounded-full bg-sun py-3 font-bold text-[#5B3E12] shadow-[0_3px_0_#E3A52E]"
          >
            确认修正
          </button>
        </div>
      </Sheet>

      {/* 调整单任务奖励（R19，家长操作） */}
      <TaskRewardSheet
        open={rewardTask !== null}
        task={rewardTask}
        busy={busy}
        onClose={() => setRewardTask(null)}
        onConfirm={(extraMinutes) => void confirmReward(extraMinutes)}
      />

      {/* 家长 PIN 门禁 */}
      <PinGateSheet
        open={pinGateOpen}
        title="家长确认"
        onSuccess={runPendingOp}
        onClose={closePinGate}
      />
    </div>
  )
}
