import { db } from '../database/db'
import type { ChildProfileRow, DailyRecordRow, DailyTaskRow, TaskStatus, TaskTemplateRow } from '../database/schema'
import { REWARD_RULES } from '../engines/rewardEngine'
import type { DayStatus } from '../types'
import { dateKeysBetween, mondayIndexOf } from '../utils/calendar'
import { addDays, todayKey } from '../utils/dateKey'
import { writeOperationLog as writeLog } from './logService'
import { recalculateDay } from './rewardService'
import { syncDailyStar, type DailyStarSyncResult } from './starService'

/**
 * 任务服务（Phase 2）：模板管理、固定任务生成、临时任务、完成/撤销、每日状态。
 * 生成规则见补充决议 R3；奖励快照见 PRD 5.4。
 */

const nowIso = () => new Date().toISOString()

/** 获取当前孩子档案（V1.0 单孩子） */
export async function getChild(): Promise<ChildProfileRow | undefined> {
  return db.childProfiles.toCollection().first()
}

/** 获取或创建孩子档案（事务内防并发重复创建） */
export async function getOrCreateChildProfile(name: string, avatar: string): Promise<ChildProfileRow> {
  const existing = await db.childProfiles.toCollection().first()
  if (existing) return existing
  return db.transaction('rw', db.childProfiles, async () => {
    const again = await db.childProfiles.toCollection().first()
    if (again) return again
    const now = nowIso()
    const id = await db.childProfiles.add({
      name,
      avatar,
      generatedThrough: addDays(todayKey(), -1),
      createdAt: now,
      updatedAt: now,
    })
    return (await db.childProfiles.get(id))!
  })
}

export async function updateChildProfile(
  id: number,
  patch: { name?: string; avatar?: string },
): Promise<void> {
  const before = await db.childProfiles.get(id)
  if (!before) return
  await db.childProfiles.update(id, { ...patch, updatedAt: nowIso() })
  await writeLog(id, 'child_update', 'ChildProfile', id, before, { ...before, ...patch })
}

/** 获取或创建某天的每日记录（默认正常学习日，无当天额外奖励，R28 补齐结转字段） */
async function ensureDailyRecord(childId: number, date: string): Promise<DailyRecordRow> {
  const existing = await db.dailyRecords.where('[childId+date]').equals([childId, date]).first()
  if (existing) return existing
  const now = nowIso()
  const id = await db.dailyRecords.add({
    childId,
    date,
    dayStatus: 'normal',
    dayBonusMinutes: 0,
    carryoverFromPrev: 0,
    carryoverToNext: 0,
    note: '',
    createdAt: now,
    updatedAt: now,
    isBackfilled: false,
  })
  return (await db.dailyRecords.get(id))!
}

/**
 * 补生成任务至 throughDate（R3）：
 * - 生成范围：generatedThrough 之后（含）至 throughDate。
 * - 与每日状态无关，特殊状态日同样生成任务。
 * - 幂等：唯一索引 [childId+date+sourceTemplateId] + generatedThrough 水位。
 * - 模板创建前的日期不生成（避免"穿越生成"）。
 */
export async function ensureTasksThrough(childId: number, throughDate: string): Promise<void> {
  const child = await db.childProfiles.get(childId)
  if (!child) return
  const start = addDays(child.generatedThrough, 1)
  if (start > throughDate) return
  const templates = await db.taskTemplates.where('childId').equals(childId).toArray()
  const dates = dateKeysBetween(start, throughDate)
  await db.transaction(
    'rw',
    db.childProfiles,
    db.dailyRecords,
    db.dailyTasks,
    db.dailySummaries,
    async () => {
      for (const date of dates) {
        const record = await ensureDailyRecord(childId, date)
        for (const template of templates) {
          if (!template.enabled) continue
          if (template.id === undefined) continue
          if (!template.weekdays.includes(mondayIndexOf(date))) continue
          if (template.createdAt.slice(0, 10) > date) continue
          const existing = await db.dailyTasks
            .where('[childId+date+sourceTemplateId]')
            .equals([childId, date, template.id])
            .first()
          if (existing) continue
          const now = nowIso()
          await db.dailyTasks.add({
            childId,
            dailyRecordId: record.id!,
            date,
            name: template.name,
            category: template.category,
            emoji: template.emoji,
            rewardMinutesSnapshot: template.rewardMinutes,
            status: 'pending',
            completedExtraMinutes: null,
            completedAt: null,
            source: 'fixed',
            sourceTemplateId: template.id,
            createdAt: now,
            updatedAt: now,
            isBackfilled: false,
          })
        }
        await recalculateDay(childId, date)
      }
      await db.childProfiles.update(childId, { generatedThrough: throughDate })
    },
  )
}

export type TemplateInput = {
  name: string
  category: string
  emoji: string
  /** 额外奖励（分钟，0-3，完成时默认值，R19） */
  rewardMinutes: number
  weekdays: number[]
  enabled: boolean
}

export async function listTemplates(childId: number): Promise<TaskTemplateRow[]> {
  return db.taskTemplates.where('childId').equals(childId).toArray()
}

/** 为单个模板生成指定日期的任务（幂等）：模板启用、星期匹配且无已有任务时生成 */
async function ensureTaskForTemplateOnDate(
  childId: number,
  template: TaskTemplateRow,
  date: string,
): Promise<boolean> {
  if (!template.enabled || template.id === undefined) return false
  if (!template.weekdays.includes(mondayIndexOf(date))) return false
  if (template.createdAt.slice(0, 10) > date) return false
  const existing = await db.dailyTasks
    .where('[childId+date+sourceTemplateId]')
    .equals([childId, date, template.id])
    .first()
  if (existing) return false
  const record = await ensureDailyRecord(childId, date)
  const now = nowIso()
  await db.dailyTasks.add({
    childId,
    dailyRecordId: record.id!,
    date,
    name: template.name,
    category: template.category,
    emoji: template.emoji,
    rewardMinutesSnapshot: template.rewardMinutes,
    status: 'pending',
    completedExtraMinutes: null,
    completedAt: null,
    source: 'fixed',
    sourceTemplateId: template.id,
    createdAt: now,
    updatedAt: now,
    isBackfilled: false,
  })
  return true
}

/**
 * 同步单个模板到今天（R24/R27，2026-11-28 修复）：
 * - 模板适用于今天且今天无该模板任务 → 生成任务；
 * - 今天的**未完成**任务同步更新名称/图标/分类/奖励快照（首页即时刷新）；
 * - 模板停用或星期不再包含今天 → 移除今天未完成的任务。
 * - 今天已完成的任务与历史日期任务始终保留（快照，PRD 5.4）。
 */
export async function syncTemplateForToday(templateId: number): Promise<void> {
  const template = await db.taskTemplates.get(templateId)
  if (!template) return
  const today = todayKey()
  await db.transaction(
    'rw',
    db.dailyRecords,
    db.dailyTasks,
    db.dailySummaries,
    async () => {
      const applies = template.enabled && template.weekdays.includes(mondayIndexOf(today))
      const todayTasks = await db.dailyTasks
        .where('[childId+date+sourceTemplateId]')
        .equals([template.childId, today, templateId])
        .toArray()
      let changed = false
      if (todayTasks.length === 0) {
        if (applies) {
          changed = await ensureTaskForTemplateOnDate(template.childId, template, today)
        }
      } else {
        for (const task of todayTasks) {
          if (task.status !== 'pending') continue // 已完成保留（快照）
          if (!applies) {
            await db.dailyTasks.delete(task.id!)
            changed = true
          } else if (
            task.name !== template.name ||
            task.category !== template.category ||
            task.emoji !== template.emoji ||
            task.rewardMinutesSnapshot !== template.rewardMinutes
          ) {
            await db.dailyTasks.update(task.id!, {
              name: template.name,
              category: template.category,
              emoji: template.emoji,
              rewardMinutesSnapshot: template.rewardMinutes,
              updatedAt: nowIso(),
            })
            changed = true
          }
        }
      }
      if (changed) await recalculateDay(template.childId, today)
    },
  )
}

export async function createTemplate(childId: number, input: TemplateInput): Promise<number> {
  const now = nowIso()
  const row = {
    childId,
    ...input,
    createdAt: now,
    updatedAt: now,
  }
  const id = (await db.taskTemplates.add(row))!
  await writeLog(childId, 'template_create', 'TaskTemplate', id, null, row)
  await syncTemplateForToday(id)
  return id
}

export async function updateTemplate(id: number, patch: Partial<TemplateInput>): Promise<void> {
  const before = await db.taskTemplates.get(id)
  if (!before) return
  const after = { ...before, ...patch, updatedAt: nowIso() }
  await db.taskTemplates.update(id, after)
  await writeLog(before.childId, 'template_update', 'TaskTemplate', id, before, after)
  // 修改/启用/停用/调整星期的模板当天立即同步到首页（R24/R27）
  await syncTemplateForToday(id)
}

/**
 * 删除模板（R26）：
 * - 同步移除今天由该模板生成的**未完成**任务并重算当日汇总（首页立即同步消失）。
 * - 已完成任务与历史日期任务保留（快照，PRD 5.4，避免改动已发生的历史与奖励）。
 */
export async function deleteTemplate(id: number): Promise<void> {
  const before = await db.taskTemplates.get(id)
  if (!before) return
  const today = todayKey()
  await db.transaction(
    'rw',
    db.taskTemplates,
    db.dailyTasks,
    db.dailyRecords,
    db.dailySummaries,
    async () => {
      let removed = false
      const todayTasks = await db.dailyTasks
        .where('[childId+date+sourceTemplateId]')
        .equals([before.childId, today, id])
        .toArray()
      for (const task of todayTasks) {
        if (task.status === 'pending') {
          await db.dailyTasks.delete(task.id!)
          removed = true
        }
      }
      await db.taskTemplates.delete(id)
      if (removed) await recalculateDay(before.childId, today)
    },
  )
  await writeLog(before.childId, 'template_delete', 'TaskTemplate', id, before, null)
}

/** 添加临时任务（与固定任务相同奖励规则，PRD 5.1）；历史日期添加即为补录（PRD 9.3） */
export async function addTempTask(
  childId: number,
  date: string,
  input: { name: string; emoji?: string; rewardMinutes?: number },
): Promise<number> {
  return db.transaction(
    'rw',
    db.dailyRecords,
    db.dailyTasks,
    db.dailySummaries,
    db.operationLogs,
    async () => {
      const record = await ensureDailyRecord(childId, date)
      const isBackfilled = date < todayKey()
      const now = nowIso()
      const snapshot = Math.max(
        0,
        Math.min(3, Math.round(input.rewardMinutes ?? 0)),
      )
      const row = {
        childId,
        dailyRecordId: record.id!,
        date,
        name: input.name,
        category: '临时',
        emoji: input.emoji ?? '✨',
        rewardMinutesSnapshot: snapshot,
        status: 'pending' as const,
        completedExtraMinutes: null,
        completedAt: null,
        source: 'temp' as const,
        sourceTemplateId: null,
        createdAt: now,
        updatedAt: now,
        isBackfilled,
      }
      const id = (await db.dailyTasks.add(row))!
      await recalculateDay(childId, date)
      await writeLog(
        childId,
        isBackfilled ? 'backfill_task_add' : 'temp_task_create',
        'DailyTask',
        id,
        null,
        row,
        date,
      )
      return id
    },
  )
}

/**
 * 完成/撤销任务：重算当天汇总，并同步当天获星流水（PRD 7.2）。
 * 返回星星同步结果（'earned' 表示刚刚获星，可触发动画；
 * needsConfirmation 表示反冲将导致负余额，需家长确认）。
 */
/**
 * 设置任务状态（R19）：pending（未完成）/ done（完成）/ cancelled（取消）。
 * - 完成：每项基础 2 分钟 + 额外奖励（0-3 分钟，未传时用任务快照默认值）。
 * - 撤销 / 取消 / 恢复：清空完成奖励。
 * 随后重算当天汇总并同步获星流水。
 */
export async function setTaskStatus(
  taskId: number,
  status: TaskStatus,
  extraMinutes?: number,
): Promise<DailyStarSyncResult | null> {
  const task = await db.dailyTasks.get(taskId)
  if (!task) return null
  await db.transaction(
    'rw',
    db.dailyTasks,
    db.dailySummaries,
    db.dailyRecords,
    db.operationLogs,
    async () => {
      if (status === 'done') {
        const value = Math.max(
          0,
          Math.min(3, Math.round(extraMinutes ?? task.rewardMinutesSnapshot ?? 0)),
        )
        await db.dailyTasks.update(taskId, {
          status,
          completedAt: nowIso(),
          completedExtraMinutes: value,
          updatedAt: nowIso(),
        })
      } else {
        await db.dailyTasks.update(taskId, {
          status,
          completedAt: null,
          completedExtraMinutes: null,
          updatedAt: nowIso(),
        })
        if (task.status !== status) {
          const action = status === 'cancelled' ? 'task_cancel' : 'task_restore'
          await writeLog(task.childId, action, 'DailyTask', taskId, task, null, task.date)
        }
      }
      await recalculateDay(task.childId, task.date)
    },
  )
  return syncDailyStar(task.childId, task.date)
}

/** 设置当天整体奖励（R17）：不计入单项任务，至少完成 1 项任务时计入总时长 */
export async function setDayBonus(
  childId: number,
  date: string,
  minutes: number,
): Promise<DailyStarSyncResult | null> {
  const value = Math.max(0, Math.round(minutes))
  await db.transaction(
    'rw',
    db.dailyRecords,
    db.dailyTasks,
    db.dailySummaries,
    db.operationLogs,
    async () => {
      const record = await ensureDailyRecord(childId, date)
      await db.dailyRecords.update(record.id!, { dayBonusMinutes: value, updatedAt: nowIso() })
      await recalculateDay(childId, date)
      await writeLog(
        childId,
        'day_bonus_set',
        'DailyRecord',
        record.id!,
        record.dayBonusMinutes ?? 0,
        value,
        date,
      )
    },
  )
  return syncDailyStar(childId, date)
}

/** 修改每日状态（R3/R11：仅影响统计口径，不删除任务、不撤销奖励） */
export async function setDayStatus(childId: number, date: string, status: DayStatus): Promise<void> {
  await db.transaction('rw', db.dailyRecords, db.operationLogs, async () => {
    const record = await ensureDailyRecord(childId, date)
    if (record.dayStatus === status) return
    await db.dailyRecords.update(record.id!, { dayStatus: status, updatedAt: nowIso() })
    await writeLog(childId, 'day_status_change', 'DailyRecord', record.id!, record, {
      ...record,
      dayStatus: status,
    }, date)
  })
}

/**
 * 删除任务（UI 仅允许删除临时任务；PRD 21.1.10 删除需确认）。
 * 删除已完成的临时任务可能影响获星，由 syncDailyStar 处理反冲。
 */
export async function deleteTask(taskId: number): Promise<DailyStarSyncResult | null> {
  const task = await db.dailyTasks.get(taskId)
  if (!task) return null
  await db.transaction(
    'rw',
    db.dailyTasks,
    db.dailySummaries,
    db.dailyRecords,
    db.operationLogs,
    async () => {
      await db.dailyTasks.delete(taskId)
      await recalculateDay(task.childId, task.date)
      await writeLog(task.childId, 'task_delete', 'DailyTask', taskId, task, null, task.date)
    },
  )
  return syncDailyStar(task.childId, task.date)
}

export async function getTasksForDate(childId: number, date: string): Promise<DailyTaskRow[]> {
  return db.dailyTasks.where('[childId+date]').equals([childId, date]).sortBy('id')
}

export async function getRecordForDate(
  childId: number,
  date: string,
): Promise<DailyRecordRow | undefined> {
  return db.dailyRecords.where('[childId+date]').equals([childId, date]).first()
}

/** 首次引导落库（R8）：创建/更新孩子档案，创建缺失的示例模板 */
export async function seedOnboarding(
  childInput: { name: string; avatar: string },
  templates: { emoji: string; name: string }[],
): Promise<number> {
  return db.transaction('rw', db.childProfiles, db.taskTemplates, db.operationLogs, async () => {
    const existing = await db.childProfiles.toCollection().first()
    const now = nowIso()
    let childId: number
    if (existing) {
      childId = existing.id!
      if (existing.name !== childInput.name || existing.avatar !== childInput.avatar) {
        await db.childProfiles.update(childId, { ...childInput, updatedAt: now })
      }
    } else {
      childId = (await db.childProfiles.add({
        ...childInput,
        generatedThrough: addDays(todayKey(), -1),
        createdAt: now,
        updatedAt: now,
      }))!
    }
    for (const template of templates) {
      const exists = await db.taskTemplates
        .where('childId')
        .equals(childId)
        .and((t) => t.name === template.name)
        .first()
      if (exists) continue
      const id = (await db.taskTemplates.add({
        childId,
        name: template.name,
        category: '习惯',
        emoji: template.emoji,
        rewardMinutes: REWARD_RULES.defaultTaskExtraMinutes,
        weekdays: [0, 1, 2, 3, 4, 5, 6],
        enabled: true,
        createdAt: now,
        updatedAt: now,
      }))!
      await writeLog(childId, 'template_create', 'TaskTemplate', id, null, template)
    }
    return childId
  })
}
