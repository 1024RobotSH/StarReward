import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Card } from '../../components/common/Card'
import { PinGateSheet } from '../../components/parent/PinGateSheet'
import { Sheet } from '../../components/common/Sheet'
import { db } from '../../database/db'
import type { DailyTaskRow } from '../../database/schema'
import { REWARD_RULES } from '../../engines/rewardEngine'
import { useLocalStorage } from '../../hooks/useLocalStorage'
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
  setTaskCompleted,
} from '../../services/taskService'
import type { DayStatus } from '../../types'
import { DAY_STATUS_META } from '../../utils/constants'
import { formatDateKey, todayKey } from '../../utils/dateKey'

/**
 * 首页：今日任务与奖励（PRD 4.2），数据来自 IndexedDB。
 * 奖励由 rewardEngine 从任务当前状态推导，不随点击次数累计（PRD 6.4）。
 */

type Props = {
  onOpenSettings: () => void
}

const TEMP_EXTRA_OPTIONS = [0, 1, 2]

export function Home({ onOpenSettings }: Props) {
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
  const [tempExtra, setTempExtra] = useState(0)
  const [commentText, setCommentText] = useState('')
  const [gateOpen, setGateOpen] = useState(false)
  const [dayBonusSheetOpen, setDayBonusSheetOpen] = useState(false)
  const [dayBonusCorrection, setDayBonusCorrection] = useState<number | null>(null)
  const pendingOp = useRef<(() => void) | null>(null)

  /** 家长操作门禁：设置家长 PIN 后需验证（未设置时仅确认弹窗保护） */
  const requireParent = (op: () => void) => {
    if (hasPin() && !isParentUnlocked()) {
      pendingOp.current = op
      setGateOpen(true)
      return
    }
    op()
  }

  // 备份提醒（R9）：距上次备份超过 7 天时应用内提示，可延后 7 天
  const [lastBackupAt, setLastBackupAt] = useLocalStorage('starReward.lastBackupAt', '')
  const backupDays = useMemo(() => {
    if (!lastBackupAt) return null
    const elapsed = Date.now() - Date.parse(lastBackupAt)
    if (!Number.isFinite(elapsed) || elapsed < 0) return null
    return Math.floor(elapsed / 86_400_000)
  }, [lastBackupAt])
  const showBackupReminder = backupDays === null || backupDays >= 7

  const status = record?.dayStatus ?? 'normal'
  const result = tasks ? summarizeTasks(tasks, record?.dayBonusMinutes ?? 0) : null
  const multiBonus = (result?.bonusMinutes ?? 0) - (result?.dayBonusMinutes ?? 0)
  const displayComment = commentRow?.parentComment || commentRow?.autoComment || ''
  const statusMeta = DAY_STATUS_META[status]
  const loading = !child || !tasks || !record || !result

  const openUndoSheet = (task: DailyTaskRow) => {
    setUndoImpact(null)
    setUndoTask(task)
    void previewUndoImpact(task.id!).then(setUndoImpact)
  }

  const handleToggle = (task: DailyTaskRow) => {
    if (busy || !tasks) return
    if (!task.completed) {
      void (async () => {
        setBusy(true)
        try {
          const syncResult = await setTaskCompleted(task.id!, true)
          if (syncResult?.state === 'earned') {
            setCelebrate(true)
            window.setTimeout(() => setCelebrate(false), 2200)
          }
        } finally {
          setBusy(false)
        }
      })()
    } else {
      requireParent(() => openUndoSheet(task))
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
      const syncResult = await setTaskCompleted(undoTask.id!, false)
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
      await addTempTask(child.id!, today, { name, extraReward: tempExtra })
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
          ⭐ 我的星星：{balance ?? '…'}颗
        </div>
        <p className="mt-3 text-lg">🌞 {child?.name ?? '小朋友'}，今天也要加油呀！</p>
        <p className="mt-1 text-sm text-cocoa/60">{formatDateKey(today)}</p>
      </header>

      {/* 备份提醒横幅（R9） */}
      {showBackupReminder && (
        <div className="mx-5 mb-4 rounded-3xl bg-softpink p-4 shadow-sm">
          <p className="text-sm font-semibold">
            💾 {backupDays === null ? '还没有备份过数据' : `已 ${backupDays} 天未备份数据`}
          </p>
          <p className="mt-1 text-xs text-cocoa/60">
            数据保存在本机浏览器（IndexedDB），清理浏览器数据可能造成丢失，建议定期导出备份。
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => setLastBackupAt(new Date().toISOString())}
              className="flex-1 rounded-2xl bg-white py-2 text-xs font-bold text-cocoa/60 shadow-sm"
            >
              7 天后再提醒
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex-1 rounded-2xl bg-sun py-2 text-xs font-bold text-cocoa shadow"
            >
              去备份
            </button>
          </div>
        </div>
      )}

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

          {loading ? (
            <Card>
              <p className="text-sm text-cocoa/50">加载中…</p>
            </Card>
          ) : (
            <>
              <div className="flex flex-col gap-3">
                {tasks!.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => void handleToggle(task)}
                    disabled={busy}
                    aria-pressed={task.completed}
                    className={`flex items-center gap-3 rounded-3xl p-4 text-left shadow-sm transition-colors disabled:opacity-60 ${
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
                      <span className="block text-sm text-cocoa/60">
                        奖励 {task.baseRewardSnapshot + task.extraRewardSnapshot} 分钟
                      </span>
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
                {tasks!.length === 0 && (
                  <Card>
                    <p className="text-sm text-cocoa/50">
                      今天还没有任务。家长可以在 ⚙️ 设置中添加任务模板哦。
                    </p>
                  </Card>
                )}
              </div>
              <p className="mt-2 text-xs text-cocoa/50">
                点击任务卡片完成；撤销完成需要家长确认
              </p>
            </>
          )}
        </section>

        {/* 今日奖励区域 */}
        <section className="mt-5">
          <Card className="bg-softblue">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-base font-bold">今日奖励</h2>
              <button
                type="button"
                onClick={() => requireParent(() => setDayBonusSheetOpen(true))}
                className="rounded-full bg-white px-3 py-1 text-xs shadow-sm"
              >
                ⚡ 当天奖励
              </button>
            </div>
            <p>任务奖励：{result?.taskMinutes ?? 0}分钟</p>
            <p>多任务奖励：{multiBonus}分钟</p>
            <p>当天奖励：{result?.dayBonusMinutes ?? 0}分钟</p>
            <p className="text-lg font-bold">今日总奖励：{result?.totalMinutes ?? 0}分钟</p>
            {result && result.starEarned === 1 && (
              <p className={`mt-1 text-lg ${celebrate ? 'animate-pop' : ''}`}>
                🌟 恭喜获得一颗星星！
              </p>
            )}
          </Card>
        </section>

        {/* 成长鼓励区域（自动点评 + 家长编辑，PRD 第十一章） */}
        <section className="mt-5">
          <Card>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-base font-bold">成长鼓励</h2>
              <button
                type="button"
                onClick={openCommentEdit}
                className="rounded-full bg-white px-3 py-1 text-xs shadow-sm"
              >
                编辑点评
              </button>
            </div>
            <p>{displayComment}</p>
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
            className="flex-1 rounded-2xl bg-white py-3 font-bold text-cocoa/60 shadow-sm"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => void confirmUndo()}
            className="flex-1 rounded-2xl bg-sun py-3 font-bold text-cocoa shadow"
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
          className="w-full rounded-2xl bg-white px-4 py-3 text-cocoa shadow-sm outline-none placeholder:text-cocoa/40"
        />
        <p className="mt-3 mb-1 text-sm font-semibold">额外奖励（基础 2 分钟 + 额外）</p>
        <div className="flex gap-2">
          {TEMP_EXTRA_OPTIONS.map((extra) => (
            <button
              key={extra}
              type="button"
              onClick={() => setTempExtra(extra)}
              className={`flex-1 rounded-2xl py-3 text-sm font-bold shadow-sm ${
                tempExtra === extra ? 'bg-sun text-cocoa' : 'bg-white text-cocoa/60'
              }`}
            >
              +{extra} 分 · 共{2 + extra}分
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void handleAddTemp()}
          disabled={busy}
          className="mt-4 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow disabled:opacity-60"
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
          className="w-full rounded-2xl bg-white px-4 py-3 text-cocoa shadow-sm outline-none placeholder:text-cocoa/40"
        />
        <button
          type="button"
          onClick={() => void saveComment()}
          disabled={busy}
          className="mt-4 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow disabled:opacity-60"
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
        <div className="mt-3 flex gap-2">
          {REWARD_RULES.dayBonusOptions.map((minutes) => (
            <button
              key={minutes}
              type="button"
              onClick={() => void handleSetDayBonus(minutes)}
              disabled={busy}
              className={`flex-1 rounded-2xl py-3 text-sm font-bold shadow-sm disabled:opacity-60 ${
                (record?.dayBonusMinutes ?? 0) === minutes
                  ? 'bg-sun text-cocoa'
                  : 'bg-white text-cocoa/60'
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
          ⚠️ 调低当天奖励后，今日将不再满足获星条件，但该星星已被兑换使用，修正后余额可能为负。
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
