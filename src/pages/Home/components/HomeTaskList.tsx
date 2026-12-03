import dayjs from 'dayjs'
import { Card } from '../../../components/common/Card'
import type { DailyTaskRow } from '../../../database/schema'
import { REWARD_RULES } from '../../../engines/rewardEngine'

/** 完成时间显示（中国大陆时区，HH:mm） */
function formatCompletedTime(iso?: string | null): string {
  if (!iso) return ''
  return dayjs.utc(iso).add(8, 'hour').format('HH:mm')
}

export type HomeTaskActions = {
  busy: boolean
  onComplete: (task: DailyTaskRow) => void
  onCancel: (task: DailyTaskRow) => void
  onRestore: (task: DailyTaskRow) => void
  onOpenRewardSheet: (task: DailyTaskRow) => void
  onOpenUndo: (task: DailyTaskRow) => void
  /** 需要家长确认才能执行的操作 */
  requireParent: (op: () => void) => void
  onAddTempClick: () => void
}

/**
 * 今日任务列表：渲染所有任务卡（完成/取消/恢复），以及底部的临时任务入口。
 */
export function HomeTaskList({
  tasks,
  completedCount,
  activeCount,
  statusLabel,
  statusEmoji,
  actions,
}: {
  tasks: DailyTaskRow[] | undefined
  completedCount: number
  activeCount: number
  statusLabel: string
  statusEmoji: string
  actions: HomeTaskActions
}) {
  const { busy, onComplete, onCancel, onRestore, onOpenRewardSheet, onOpenUndo, requireParent, onAddTempClick } =
    actions

  return (
    <section className="mt-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-0.5">
        <h2 className="text-lg font-bold">
          今日任务
          <span className="ml-2 text-xs font-normal text-muted">
            {completedCount}/{activeCount} 已完成 · {statusEmoji} {statusLabel}
          </span>
        </h2>
      </div>

      {tasks === undefined ? (
        <Card>
          <p className="text-sm text-cocoa/50">加载中…</p>
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-2.5">
            {tasks.map((task) => {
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
                        : 'card-surface border-[#F5EADA] bg-white'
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
                        onClick={() => onComplete(task)}
                        disabled={busy}
                        className="rounded-full bg-sun px-4 py-2 text-[13px] font-extrabold text-[#5B3E12] shadow-[0_3px_0_#E3A52E] disabled:opacity-60"
                      >
                        完成 ✓
                      </button>
                      <button
                        type="button"
                        onClick={() => requireParent(() => onCancel(task))}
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
                          onClick={() => requireParent(() => onOpenRewardSheet(task))}
                          disabled={busy}
                          className="underline underline-offset-2"
                        >
                          +奖励
                        </button>
                        <button
                          type="button"
                          onClick={() => requireParent(() => onOpenUndo(task))}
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
                      onClick={() => requireParent(() => onRestore(task))}
                      disabled={busy}
                      className="shrink-0 rounded-full border border-line bg-white px-4 py-2 text-xs font-bold text-cocoa/60 shadow-sm"
                    >
                      恢复
                    </button>
                  )}
                </div>
              )
            })}
            {tasks.length === 0 && (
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
              onClick={onAddTempClick}
              className="text-xs font-bold text-[#8A6412] underline underline-offset-2"
            >
              ＋ 临时任务
            </button>
          </div>
        </>
      )}
    </section>
  )
}
