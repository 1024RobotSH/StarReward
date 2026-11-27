import { db } from '../database/db'
import type { DailyCommentRow } from '../database/schema'
import { generateAutoComment } from '../utils/autoComment'

/**
 * 家长点评服务（PRD 第十一章）。
 *
 * 重要：getDailyComment 必须保持【只读】——它被 useLiveQuery 的查询函数调用，
 * Dexie 的 liveQuery 上下文禁止任何写操作（写操作会抛 ReadOnlyError 导致页面崩溃）。
 * 自动点评的持久化由 syncDailyComment 在 liveQuery 之外（useEffect）执行。
 *
 * - 自动点评按当前任务数据实时计算，展示时优先显示家长点评。
 * - 特殊状态日不生成负面点评（11.3，由 generateAutoComment 保证）。
 */

const nowIso = () => new Date().toISOString()

async function computeAutoComment(childId: number, date: string): Promise<string> {
  const [tasks, record] = await Promise.all([
    db.dailyTasks.where('[childId+date]').equals([childId, date]).toArray(),
    db.dailyRecords.where('[childId+date]').equals([childId, date]).first(),
  ])
  // R19：已取消任务不计入计划与完成
  const activeTasks = tasks.filter((t) => t.status !== 'cancelled')
  const completedCount = activeTasks.filter((t) => t.status === 'done').length
  return generateAutoComment(completedCount, activeTasks.length, record?.dayStatus ?? 'normal')
}

/**
 * 只读：获取当天点评（liveQuery 安全）。
 * 已存在的行返回其实时自动点评（不写库）；不存在的行返回未落库的虚拟行。
 */
export async function getDailyComment(childId: number, date: string): Promise<DailyCommentRow> {
  const autoComment = await computeAutoComment(childId, date)
  const existing = await db.dailyComments.where('[childId+date]').equals([childId, date]).first()
  if (existing) {
    return { ...existing, autoComment }
  }
  return { childId, date, autoComment, parentComment: '', updatedAt: nowIso() }
}

/** 持久化自动点评（仅在 liveQuery 之外调用，如页面 useEffect） */
export async function syncDailyComment(childId: number, date: string): Promise<void> {
  const autoComment = await computeAutoComment(childId, date)
  const existing = await db.dailyComments.where('[childId+date]').equals([childId, date]).first()
  if (existing) {
    if (existing.autoComment !== autoComment) {
      await db.dailyComments.update(existing.id!, { autoComment, updatedAt: nowIso() })
    }
  } else {
    await db.dailyComments.add({
      childId,
      date,
      autoComment,
      parentComment: '',
      updatedAt: nowIso(),
    })
  }
}

/** 编辑家长点评（写入操作日志） */
export async function setParentComment(
  childId: number,
  date: string,
  text: string,
): Promise<void> {
  const autoComment = await computeAutoComment(childId, date)
  await db.transaction('rw', db.dailyComments, db.operationLogs, async () => {
    const existing = await db.dailyComments.where('[childId+date]').equals([childId, date]).first()
    if (existing) {
      if (existing.parentComment === text && existing.autoComment === autoComment) return
      await db.dailyComments.update(existing.id!, {
        parentComment: text,
        autoComment,
        updatedAt: nowIso(),
      })
      await db.operationLogs.add({
        childId,
        date,
        action: 'parent_comment_edit',
        entityType: 'DailyComment',
        entityId: existing.id!,
        before: JSON.stringify(existing.parentComment),
        after: JSON.stringify(text),
        createdAt: nowIso(),
      })
    } else {
      const id = (await db.dailyComments.add({
        childId,
        date,
        autoComment,
        parentComment: text,
        updatedAt: nowIso(),
      }))!
      await db.operationLogs.add({
        childId,
        date,
        action: 'parent_comment_edit',
        entityType: 'DailyComment',
        entityId: id,
        before: JSON.stringify(''),
        after: JSON.stringify(text),
        createdAt: nowIso(),
      })
    }
  })
}
