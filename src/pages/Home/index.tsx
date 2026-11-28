import dayjs from 'dayjs'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Card } from '../../components/common/Card'
import { PinGateSheet } from '../../components/parent/PinGateSheet'
import { ProgressBar } from '../../components/common/ProgressBar'
import { Sheet } from '../../components/common/Sheet'
import { TaskRewardSheet, type TaskRewardInfo } from '../../components/task/TaskRewardSheet'
import { db } from '../../database/db'
import type { DailyTaskRow } from '../../database/schema'
import { REWARD_RULES } from '../../engines/rewardEngine'
import { getDailyComment, setParentComment, syncDailyComment } from '../../services/commentService'
import { hasPin, isParentUnlocked } from '../../services/pinService'
import { summarizeTasks } from '../../services/rewardService'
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

/**
 * 首页：今日任务与奖励，数据来自 IndexedDB。
 * 奖励由 rewardEngine 从任务当前状态推导，不随点击次数累计（PRD 6.4）。
 * 布局依据 UI 优化设计稿 01：进度环 Hero、任务卡、三分类奖励 + 获星进度。
 */

/** 完成时间显示（中国大陆时区，HH:mm） */
function formatCompletedTime(iso?: string | null): string {
  if (!iso) return ''
  return dayjs.utc(iso).add(8, 'hour').format('HH:mm')
}

/** 日期键 → 「星期X」（周一为一周开始，R2） */
function weekdayLabelOf(key: string): string {
  return `星期${WEEKDAY_LABELS[(dayjs.utc(key).day() + 6) % 7]}`
}

export function Home() {
  const today = useMemo(() => todayKey(), [])
  const child = useLiveQuery(() => db.childProfiles.toCollection().first(), [])
  const tasks = useLiveQuery(
    () => (child ? getTasksForDate(child.id!, today) : undefined),
    [child?.id, today],
  )
  const record = useLiveQuery(
    () => (child ? getRecordForDate(child.id!, today) : undefined),
    [child?.id, today],
  )
  const balance = useLiveQuery(
    () => (child ? getStarBalance(child.id!) : undefined),
    [child?.id],
  )
  const commentRow = useLiveQuery(
    () => (child ? getDailyComment(child.id!, today) : undefined),
    [child?.id, today],
  )

  // 自动点评持久化必须在 liveQuery 之外执行（写库）
  useEffect(() => {
    if (child) void syncDailyComment(child.id!, today)
  }, [child, today])

  const [celebrate, setCelebrate] = useState(false)
  const [busy, setBusy] = useState(false)
  const [undoTask, setUndoTask] = useState<DailyTaskRow | null>(null)
  const [undoImpact, setUndoImpact] = useState<UndoImpact | null>(null)
  const [tempSheetOpen, setTempSheetOpen] = useState(false)
  const [statusSheetOpen, setStatusSheetOpen] = useState(false)
  const [commentSheetOpen, setCommentSheetOpen] = useState(false)
  const [tempName, setTempName] = useState('')
  const [commentText, setCommentText] = useState('')
  const [gateOpen, setGateOpen] = useState(false)
  const [dayBonusSheetOpen, setDayBonusSheetOpen] = useState(false)
  const [dayBonusCorrection, setDayBonusCorrection] = useState<number | null>(null)
  const [rewardTask, setRewardTask] = useState<TaskRewardInfo | null>(null)
  const pendingOp = useRef<(() => void) | null>(null)
  const pendingRewardRef = useRef<number | null>(null)

  /** 家长操作门禁：设置家长 PIN 后需验证（未设置时仅确认弹窗保护） */
  const requireParent = (op: () => void) => {
    if (hasPin() && !isParentUnlocked()) {
      pendingOp.current = op
      setGateOpen(true)
      return
    }
    op()
  }

  const status = record?.dayStatus ?? 'normal'
  const result = tasks ? summarizeTasks(tasks, record?.dayBonusMinutes ?? 0) : null
  const displayComment = commentRow?.parentComment || commentRow?.autoComment || ''
  const statusMeta = DAY_STATUS_META[status]
  const loading = !child || !tasks || !record || !result

  const activeCount = tasks ? tasks.filter((task) => task.status !== 'cancelled').length : 0
  const completedCount = result?.completedCount ?? 0
  /** Hero 进度环：完成 / 未取消任务数 */
  const ringPercent = activeCount > 0 ? Math.round((completedCount / activeCount) * 100) : 0
  const minutesToStar = Math.max(0, 10 - (result?.totalMinutes ?? 0))

  const openUndoSheet = (task: DailyTaskRow) => {
    setUndoImpact(null)
    setUndoTask(task)
    void previewUndoImpact(task.id!).then(setUndoImpact)
  }

  /** 完成：直接完成（基础 2 分钟 + 任务默认奖励，R19，不弹窗） */
  const handleComplete = async (task: DailyTaskRow) => {
    if (busy || !tasks) return
    setBusy(true)
    try {
      const syncResult = await setTaskStatus(task.id!, 'done')
      if (syncResult?.state === 'earned') {
        setCelebrate(true)
        window.setTimeout(() => setCelebrate(false), 2200)
      }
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

  const openRewardSheet = (task: DailyTaskRow) => {
    pendingRewardRef.current = task.id!
    setRewardTask({
      name: task.name,
      emoji: task.emoji,
      currentExtraMinutes: task.completedExtraMinutes ?? task.rewardMinutesSnapshot,
    })
  }

  const confirmReward = async (extraMinutes: number) => {
    const taskId = pendingRewardRef.current
    if (taskId === null || busy) return
    setBusy(true)
    try {
      const syncResult = await setTaskStatus(taskId, 'done', extraMinutes)
      setRewardTask(null)
      if (syncResult?.state === 'earned') {
        setCelebrate(true)
        window.setTimeout(() => setCelebrate(false), 2200)
      }
    } finally {
      setBusy(false)
    }
  }

  const handleSetDayBonus = async (minutes: number) => {
    if (!child || busy) return
    setBusy(true)
    try {
      const syncResult = await setDayBonus(child.id!, today, minutes)
      setDayBonusSheetOpen(false)
      if (syncResult?.state === 'earned') {
        setCelebrate(true)
        window.setTimeout(() => setCelebrate(false), 2200)
      }
      if (syncResult?.needsConfirmation) {
        setDayBonusCorrection(minutes)
      }
    } finally {
      setBusy(false)
    }
  }

  const confirmDayBonusCorrection = async () => {
    if (!child) return
    setBusy(true)
    try {
      await confirmDailyStarRevocation(child.id!, today)
      setDayBonusCorrection(null)
    } finally {
      setBusy(false)
    }
  }

  const confirmUndo = async () => {
    if (!undoTask || !child) return
    setBusy(true)
    try {
      const syncResult = await setTaskStatus(undoTask.id!, 'pending')
      if (syncResult?.needsConfirmation) {
        // 星星已被使用，家长在弹窗中已确认修正（PRD 7.6）
        await confirmDailyStarRevocation(child.id!, today)
      }
      setUndoTask(null)
      setUndoImpact(null)
    } finally {
      setBusy(false)
    }
  }

  const handleAddTemp = async () => {
    const name = tempName.trim()
    if (!name || !child || busy) return
    setBusy(true)
    try {
      await addTempTask(child.id!, today, { name })
      setTempName('')
      setTempSheetOpen(false)
    } finally {
      setBusy(false)
    }
  }

  const handleStatusChange = async (nextStatus: DayStatus) => {
    if (!child || busy) return
    setBusy(true)
    try {
      await setDayStatus(child.id!, today, nextStatus)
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
    if (!child || busy) return
    setBusy(true)
    try {
      await setParentComment(child.id!, today, commentText.trim())
      setCommentSheetOpen(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="pb-32">
      {/* 顶部区域：标题 + 日期 + 星星余额胶囊（设计稿 01） */}
      <header className="px-5 pt-8 pb-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold leading-tight tracking-tight">星愿 ✨</h1>
            <p className="mt-1 text-xs text-muted">
              {formatDateKey(today)} · {weekdayLabelOf(today)}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-sm font-bold shadow-[0_4px_12px_rgba(133,99,48,0.06)]">
            ⭐ {balance ?? '…'}
          </span>
        </div>
      </header>

      <main className="px-5">
        {/* 今日进度 Hero（进度环 + 今日奖励大数字 + 全宽获星进度条） */}
        <div className="rounded-[26px] border border-[#F7D98A] bg-gradient-to-br from-sun-soft via-sun to-sun p-3.5 shadow-[0_10px_22px_rgba(230,170,50,0.18)]">
          <div className="flex items-center gap-3.5">
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full"
              style={{
                background: `conic-gradient(#ffffff 0 ${ringPercent}%, rgba(255,255,255,0.38) ${ringPercent}% 100%)`,
              }}
            >
              <div className="flex h-[50px] w-[50px] flex-col items-center justify-center rounded-full bg-[#FFDA82]">
                <b className="text-[17px] leading-none">
                  {completedCount}/{activeCount}
                </b>
                <span className="mt-0.5 text-[10px] text-[#8A6412]">已完成</span>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-lg font-bold leading-tight">早上好，{child?.name}！</h3>
              <p className="text-[13px] text-[#7A591C]">今天也要加油呀 🌞</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[10px] font-bold text-[#7A591C]">今日奖励</p>
              <p className="text-[26px] font-black leading-none text-[#5B3E12]">
                {result?.totalMinutes ?? 0}
                <span className="ml-0.5 text-xs font-bold">分钟</span>
              </p>
            </div>
          </div>
          {/* 全宽获星进度条 */}
          <div className="mt-2.5 rounded-2xl bg-white/80 px-3 py-2">
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#7A591C]">
              <span className={`truncate ${celebrate ? 'animate-pop' : ''}`}>
                {result?.starEarned
                  ? '🌟 已获得今日星星！'
                  : activeCount > 0
                    ? `再得 ${minutesToStar} 分钟，收获 ⭐`
                    : '今天还没有任务，去「我的」添加吧'}
              </span>
              {activeCount > 0 && (
                <span className="shrink-0 tabular-nums">{result?.totalMinutes ?? 0} / 10 分钟</span>
              )}
            </div>
            <div className="mt-1">
              <ProgressBar value={result?.totalMinutes ?? 0} max={10} />
            </div>
          </div>
        </div>

        {/* 今日任务区域 */}
        <section className="mt-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-0.5">
            <h2 className="text-lg font-bold">
              今日任务
              <span className="ml-2 text-xs font-normal text-muted">
                {completedCount}/{activeCount} 已完成 · {statusMeta.emoji} {statusMeta.label}
              </span>
            </h2>
          </div>

          {loading ? (
            <Card>
              <p className="text-sm text-cocoa/50">加载中…</p>
            </Card>
          ) : (
            <>
              <div className="flex flex-col gap-2.5">
                {tasks!.map((task) => {
                  const cancelled = task.status === 'cancelled'
                  const done = task.status === 'done'
                  const minutes = done
                    ? REWARD_RULES.baseTaskMinutes + (task.completedExtraMinutes ?? 0)
                    : REWARD_RULES.baseTaskMinutes + task.rewardMinutesSnapshot
                  return (
                    <div
                      key={task.id}
                      className={`flex items-center gap-3 rounded-[20px] border p-3 shadow-[0_4px_12px_rgba(133,99,48,0.06)] transition-colors ${
                        cancelled
                          ? 'border-line bg-white/50 opacity-60'
                          : done
                            ? 'border-[#DFF2E7] bg-softgreen/60'
                            : 'border-[#F5EADA] bg-white'
                      }`}
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-softblue text-[22px]">
                        {task.emoji}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-base font-semibold leading-snug">
                          <span className="truncate">{task.name}</span>
                          {task.source === 'temp' && (
                            <span className="shrink-0 rounded-md bg-softpink px-1.5 py-0.5 text-[10px] font-bold text-[#B95C42]">
                              临时
                            </span>
                          )}
                          {cancelled && (
                            <span className="shrink-0 text-xs font-normal text-muted">已取消</span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted">
                          {done
                            ? `+${minutes} 分钟 · ${formatCompletedTime(task.completedAt)} 完成`
                            : `+${minutes} 分钟 · 待完成`}
                        </span>
                      </span>
                      {!done && !cancelled && (
                        <span className="flex shrink-0 flex-col items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleComplete(task)}
                            disabled={busy}
                            className="rounded-full bg-sun px-4 py-2 text-[13px] font-extrabold text-[#5B3E12] shadow-[0_3px_0_#E3A52E] disabled:opacity-60"
                          >
                            完成 ✓
                          </button>
                          <button
                            type="button"
                            onClick={() => requireParent(() => void handleCancel(task))}
                            disabled={busy}
                            className="text-[10px] text-muted underline underline-offset-2"
                          >
                            取消任务
                          </button>
                        </span>
                      )}
                      {done && (
                        <span className="flex shrink-0 flex-col items-center gap-1">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-mint text-sm font-extrabold text-white">
                            ✓
                          </span>
                          <span className="flex gap-2 text-[10px] text-muted">
                            <button
                              type="button"
                              onClick={() => requireParent(() => openRewardSheet(task))}
                              disabled={busy}
                              className="underline underline-offset-2"
                            >
                              +奖励
                            </button>
                            <button
                              type="button"
                              onClick={() => requireParent(() => openUndoSheet(task))}
                              disabled={busy}
                              className="underline underline-offset-2"
                            >
                              撤销
                            </button>
                          </span>
                        </span>
                      )}
                      {cancelled && (
                        <button
                          type="button"
                          onClick={() => requireParent(() => void handleRestore(task))}
                          disabled={busy}
                          className="shrink-0 rounded-full border border-line bg-white px-4 py-2 text-xs font-bold text-cocoa/60 shadow-sm"
                        >
                          恢复
                        </button>
                      )}
                    </div>
                  )
                })}
                {tasks!.length === 0 && (
                  <Card>
                    <p className="text-sm text-cocoa/50">
                      今天还没有任务。家长可以在「我的」→「任务管理」中添加任务哦。
                    </p>
                  </Card>
                )}
              </div>
              <div className="mt-2 flex items-center justify-between px-0.5">
                <p className="text-[11px] text-muted">撤销、取消与调整奖励需要家长确认</p>
                <button
                  type="button"
                  onClick={() => setTempSheetOpen(true)}
                  className="text-xs font-bold text-[#8A6412] underline underline-offset-2"
                >
                  ＋ 临时任务
                </button>
              </div>
            </>
          )}
        </section>

        {/* 今日奖励区域（三分类：基础 / 任务 / 当天奖励，R19）+ 获星进度 */}
        <section className="mt-4">
          <Card>
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-lg font-bold">今日奖励</h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStatusSheetOpen(true)}
                  className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold shadow-sm"
                >
                  {statusMeta.emoji} {statusMeta.label}
                </button>
                <button
                  type="button"
                  onClick={() => requireParent(() => setDayBonusSheetOpen(true))}
                  className="rounded-full bg-sun px-3 py-1.5 text-xs font-bold text-[#5B3E12] shadow-sm"
                >
                  ⚡ 当天奖励
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3 rounded-2xl bg-softblue px-3 py-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-lg">
                  🏆
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-bold leading-tight">基础奖励</span>
                  <span className="block text-xs text-muted">完成 2 项及以上 +5 分钟</span>
                </span>
                <span className="shrink-0 text-lg font-extrabold">
                  {result?.baseBonusMinutes ?? 0}′
                </span>
              </div>
              <div className="flex items-center gap-3 rounded-2xl bg-softgreen px-3 py-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-lg">
                  ✅
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-bold leading-tight">任务时长</span>
                  <span className="block text-xs text-muted">每项基础 2 分钟 + 任务奖励</span>
                </span>
                <span className="shrink-0 text-lg font-extrabold">{result?.taskMinutes ?? 0}′</span>
              </div>
              <div className="flex items-center gap-3 rounded-2xl bg-sun-soft px-3 py-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-lg">
                  ⚡
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-bold leading-tight">当天奖励</span>
                  <span className="block text-xs text-muted">表现优异额外奖励（最多 5 分钟）</span>
                </span>
                <span className="shrink-0 text-lg font-extrabold">
                  {result?.dayBonusMinutes ?? 0}′
                </span>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
              <span className="text-base font-bold">今日总奖励</span>
              <span className="text-xl font-extrabold">{result?.totalMinutes ?? 0}分钟</span>
            </div>
            {result && result.starEarned === 1 && (
              <p className={`mt-2 text-center text-base font-bold text-[#A8700C] ${celebrate ? 'animate-pop' : ''}`}>
                🌟 恭喜获得一颗星星！
              </p>
            )}
          </Card>
        </section>

        {/* 成长鼓励区域（自动点评 + 家长编辑，PRD 第十一章） */}
        <section className="mt-4">
          <Card>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-lg font-bold">成长鼓励</h2>
              <button
                type="button"
                onClick={openCommentEdit}
                className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold shadow-sm"
              >
                编辑点评
              </button>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="text-xl">🌈</span>
              <div>
                <p className="text-sm leading-relaxed">{displayComment}</p>
                <p className="mt-1 text-[10px] text-muted">自动点评 · 家长可编辑</p>
              </div>
            </div>
          </Card>
        </section>
      </main>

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
          className="mt-4 w-full rounded-full bg-sun py-3 font-bold text-[#5B3E12] shadow-[0_3px_0_#E3A52E] disabled:opacity-60"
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
              onClick={() => void handleSetDayBonus(minutes)}
              disabled={busy}
              className={`rounded-2xl border py-3 text-sm font-bold shadow-sm disabled:opacity-60 ${
                (record?.dayBonusMinutes ?? 0) === minutes
                  ? 'border-sun bg-sun text-[#5B3E12]'
                  : 'border-line bg-white text-cocoa/60'
              }`}
            >
              {minutes} 分钟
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
    </div>
  )
}
