import { db } from '../database/db'
import type { DailyCommentRow } from '../database/schema'
import { generateAutoComment } from '../utils/autoComment'

/**
 * 家长点评服务（PRD 第十一章）：
 * - 自动点评由任务完成情况推导，每次读取时按当前数据重算（保证不过期）。
 * - 家长点评 parentComment 始终保留，展示时优先于自动点评。
 * - 特殊状态日不生成负面点评（11.3，由 generateAutoComment 保证）。
 */

const nowIso = () => new Date().toISOString()

/** 获取某天点评（不存在则创建；自动点评过期则更新） */
export async function getDailyComment(childId: number, date: string): Promise<DailyCommentRow> {
  const [tasks, record] = await Promise.all([
    db.dailyTasks.where('[childId+date]').equals([childId, date]).toArray(),
    db.dailyRecords.where('[childId+date]').equals([childId, date]).first(),
  ])
  const completedCount = tasks.filter((t) => t.completed).length
  const autoComment = generateAutoComment(completedCount, tasks.length, record?.dayStatus ?? 'normal')
  const existing = await db.dailyComments.where('[childId+date]').equals([childId, date]).first()
  if (existing) {
    if (existing.autoComment !== autoComment) {
      await db.dailyComments.update(existing.id!, { autoComment, updatedAt: nowIso() })
      return { ...existing, autoComment }
    }
    return existing
  }
  const row: Omit<DailyCommentRow, 'id'> = {
    childId,
    date,
    autoComment,
    parentComment: '',
    updatedAt: nowIso(),
  }
  const id = (await db.dailyComments.add(row))!
  return { ...row, id }
}

/** 编辑家长点评（写入操作日志） */
export async function setParentComment(
  childId: number,
  date: string,
  text: string,
): Promise<void> {
  const current = await getDailyComment(childId, date)
  if (current.parentComment === text) return
  await db.transaction('rw', db.dailyComments, db.operationLogs, async () => {
    await db.dailyComments.update(current.id!, { parentComment: text, updatedAt: nowIso() })
    await db.operationLogs.add({
      childId,
      date,
      action: 'parent_comment_edit',
      entityType: 'DailyComment',
      entityId: current.id!,
      before: JSON.stringify(current.parentComment),
      after: JSON.stringify(text),
      createdAt: nowIso(),
    })
  })
}
