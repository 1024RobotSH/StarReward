import JSZip from 'jszip'
import { db, DB_VERSION } from '../database/db'
import type {
  ChildProfileRow,
  DailyCommentRow,
  DailyRecordRow,
  DailySummaryRow,
  DailyTaskRow,
  GiftRedemptionRow,
  GiftSettingRow,
  OperationLogRow,
  StarTransactionRow,
  TaskTemplateRow,
} from '../database/schema'
import { DAY_STATUS_META } from '../utils/constants'
import { todayKey } from '../utils/dateKey'
import { recalculateDay } from './rewardService'
import { replayBalancesWithin } from './starService'

/**
 * 数据备份与恢复服务（PRD 第十三章 + 补充决议 R7/R10）。
 *
 * - JSON 完整备份：全部 10 张表 + 备份格式/版本/数据库版本/导出时间。
 * - 恢复为整体替换：先完整校验，再在单个事务中清空并写入，失败整体回滚（R7）。
 * - PIN 验证数据在 localStorage，不进入备份（R6）。
 * - CSV 导出统一 UTF-8 带 BOM（R10）。
 */

export const BACKUP_FORMAT = 'star-reward-backup'
export const BACKUP_VERSION = 1

/** 旧版基础+额外奖励换算为单一奖励值（1-3 封顶，R18） */
function clampReward(value: unknown): number {
  return Math.max(1, Math.min(3, Math.round(Number(value) || 2)))
}

/** 额外奖励换算（0-3 封顶，R19） */
function clampExtra(value: unknown): number {
  return Math.max(0, Math.min(3, Math.round(Number(value) || 0)))
}

export type BackupPayload = {
  format: string
  version: number
  dbVersion: number
  exportedAt: string
  data: {
    childProfiles: ChildProfileRow[]
    taskTemplates: TaskTemplateRow[]
    dailyRecords: DailyRecordRow[]
    dailyTasks: DailyTaskRow[]
    dailySummaries: DailySummaryRow[]
    starTransactions: StarTransactionRow[]
    giftSettings: GiftSettingRow[]
    giftRedemptions: GiftRedemptionRow[]
    dailyComments: DailyCommentRow[]
    operationLogs: OperationLogRow[]
  }
}

const TABLE_KEYS = [
  'childProfiles',
  'taskTemplates',
  'dailyRecords',
  'dailyTasks',
  'dailySummaries',
  'starTransactions',
  'giftSettings',
  'giftRedemptions',
  'dailyComments',
  'operationLogs',
] as const

const ALL_TABLES = [
  db.childProfiles,
  db.taskTemplates,
  db.dailyRecords,
  db.dailyTasks,
  db.dailySummaries,
  db.starTransactions,
  db.giftSettings,
  db.giftRedemptions,
  db.dailyComments,
  db.operationLogs,
]

/** 导出完整备份（PRD 13.1） */
export async function exportBackup(): Promise<BackupPayload> {
  const [
    childProfiles,
    taskTemplates,
    dailyRecords,
    dailyTasks,
    dailySummaries,
    starTransactions,
    giftSettings,
    giftRedemptions,
    dailyComments,
    operationLogs,
  ] = await Promise.all([
    db.childProfiles.toArray(),
    db.taskTemplates.toArray(),
    db.dailyRecords.toArray(),
    db.dailyTasks.toArray(),
    db.dailySummaries.toArray(),
    db.starTransactions.toArray(),
    db.giftSettings.toArray(),
    db.giftRedemptions.toArray(),
    db.dailyComments.toArray(),
    db.operationLogs.toArray(),
  ])
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    dbVersion: DB_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      childProfiles,
      taskTemplates,
      dailyRecords,
      dailyTasks,
      dailySummaries,
      starTransactions,
      giftSettings,
      giftRedemptions,
      dailyComments,
      operationLogs,
    },
  }
}

/** 下载备份文件 */
export function downloadBackup(payload: BackupPayload): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `star-reward-backup-${todayKey()}.json`
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}

export type ValidationResult =
  | { ok: true; payload: BackupPayload }
  | { ok: false; errors: string[] }

/** 校验备份文件（PRD 13.2）：格式、版本、必要字段、数据关联关系 */
export function validateBackup(raw: unknown): ValidationResult {
  const errors: string[] = []
  if (typeof raw !== 'object' || raw === null) {
    return { ok: false, errors: ['备份文件不是有效的 JSON 对象'] }
  }
  const p = raw as Record<string, unknown>
  if (p.format !== BACKUP_FORMAT) errors.push(`备份格式不正确（format=${String(p.format)}）`)
  if (p.version !== BACKUP_VERSION) errors.push(`备份版本不支持（version=${String(p.version)}）`)
  if (typeof p.dbVersion !== 'number') errors.push('缺少数据库版本号')
  const data = p.data as Record<string, unknown> | undefined
  if (!data || typeof data !== 'object') {
    return { ok: false, errors: [...errors, '缺少 data 数据块'] }
  }
  for (const key of TABLE_KEYS) {
    if (!Array.isArray(data[key])) errors.push(`数据表 ${key} 缺失或格式错误`)
  }
  if (errors.length > 0) return { ok: false, errors }

  // 数据关联关系检查
  const recordIds = new Set((data.dailyRecords as DailyRecordRow[]).map((r) => r.id))
  for (const task of data.dailyTasks as DailyTaskRow[]) {
    if (task.dailyRecordId === undefined || !recordIds.has(task.dailyRecordId)) {
      errors.push(`任务「${task.name ?? task.id}」关联的每日记录不存在`)
      break
    }
  }
  const templateIds = new Set((data.taskTemplates as TaskTemplateRow[]).map((t) => t.id))
  for (const task of data.dailyTasks as DailyTaskRow[]) {
    if (task.sourceTemplateId != null && !templateIds.has(task.sourceTemplateId)) {
      errors.push(`任务「${task.name ?? task.id}」关联的任务模板不存在`)
      break
    }
  }
  const redemptionIds = new Set((data.giftRedemptions as GiftRedemptionRow[]).map((r) => r.id))
  for (const tx of data.starTransactions as StarTransactionRow[]) {
    if (tx.redemptionId != null && !redemptionIds.has(tx.redemptionId)) {
      errors.push('星星流水关联的兑换记录不存在')
      break
    }
  }
  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, payload: p as unknown as BackupPayload }
}

/**
 * 整体替换恢复（R7）：
 * 校验全部通过后，在单个事务中清空全部表并写入备份数据；
 * 事务失败整体回滚，不留部分数据。随后重算派生数据（每日汇总、余额快照 R5）。
 */
export async function restoreBackup(payload: BackupPayload): Promise<void> {
  const validation = validateBackup(payload)
  if (!validation.ok) {
    throw new Error(`备份校验失败：${validation.errors.join('；')}`)
  }
  const data = payload.data
  // dbVersion < 4 的旧备份使用旧奖励模型，需要换算（R18/R19）
  const isLegacyBackup = payload.dbVersion < 4
  await db.transaction('rw', ALL_TABLES, async () => {
    await Promise.all(ALL_TABLES.map((table) => table.clear()))
    await db.childProfiles.bulkAdd(data.childProfiles)
    await db.taskTemplates.bulkAdd(
      data.taskTemplates.map((raw) => {
        const row = raw as unknown as Record<string, unknown>
        const legacy = Number(row.baseReward ?? 0) + Number(row.extraReward ?? 0)
        const value =
          typeof raw.rewardMinutes === 'number' ? raw.rewardMinutes : clampReward(legacy)
        // 旧模型 rewardMinutes 为完成总时长（1-3）→ 换算为额外奖励（0-1）
        return {
          ...raw,
          rewardMinutes: isLegacyBackup ? clampExtra(value - 2) : clampExtra(value),
        } as TaskTemplateRow
      }),
    )
    // 兼容 v1 备份：缺少当天奖励字段的旧数据补 0（R17）
    await db.dailyRecords.bulkAdd(
      data.dailyRecords.map((record) => ({
        ...record,
        dayBonusMinutes: record.dayBonusMinutes ?? 0,
      })),
    )
    await db.dailyTasks.bulkAdd(
      data.dailyTasks.map((raw) => {
        const row = raw as unknown as Record<string, unknown>
        const legacy = Number(row.baseRewardSnapshot ?? 0) + Number(row.extraRewardSnapshot ?? 0)
        const wasCompleted = Boolean(row.completed ?? raw.status === 'done')
        const legacyTotal = row.completedRewardMinutes ?? (wasCompleted ? clampReward(legacy) : null)
        const snapshotValue =
          typeof raw.rewardMinutesSnapshot === 'number'
            ? raw.rewardMinutesSnapshot
            : clampReward(legacy)
        return {
          ...raw,
          rewardMinutesSnapshot: isLegacyBackup
            ? clampExtra(snapshotValue - 2)
            : clampExtra(snapshotValue),
          status:
            raw.status === 'done' || raw.status === 'pending' || raw.status === 'cancelled'
              ? raw.status
              : wasCompleted
                ? ('done' as const)
                : ('pending' as const),
          completedExtraMinutes:
            typeof raw.completedExtraMinutes === 'number'
              ? clampExtra(raw.completedExtraMinutes)
              : typeof legacyTotal === 'number'
                ? clampExtra(legacyTotal - 2)
                : null,
        } as DailyTaskRow
      }),
    )
    await db.dailySummaries.bulkAdd(data.dailySummaries)
    await db.starTransactions.bulkAdd(data.starTransactions)
    await db.giftSettings.bulkAdd(data.giftSettings)
    await db.giftRedemptions.bulkAdd(data.giftRedemptions)
    await db.dailyComments.bulkAdd(data.dailyComments)
    await db.operationLogs.bulkAdd(data.operationLogs)

    // 重新计算派生数据（PRD 13.2）：每日汇总 + 星星余额快照
    const childIds = new Set(data.dailyTasks.map((t) => t.childId))
    for (const childId of childIds) {
      const dates = new Set(
        data.dailyTasks.filter((t) => t.childId === childId).map((t) => t.date),
      )
      for (const date of dates) {
        await recalculateDay(childId, date)
      }
      await replayBalancesWithin(childId)
    }
  })
}

// ---------- CSV 导出（R10：UTF-8 带 BOM） ----------

function escapeCsv(value: unknown): string {
  const s = String(value ?? '')
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function buildCsv(header: string[], rows: unknown[][]): string {
  return '﻿' + [header, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n')
}

export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}

const TX_TYPE_LABELS: Record<string, string> = {
  daily_earned: '每日获星',
  gift_spent: '礼物兑换',
  manual_add: '人工增加',
  manual_deduct: '人工扣减',
  correction: '修正',
  reversal: '反向冲销',
}

function yesNo(value: boolean): string {
  return value ? '是' : '否'
}

const TASK_STATUS_LABELS: Record<string, string> = {
  pending: '未完成',
  done: '完成',
  cancelled: '已取消',
}

export async function buildDailyTasksCsv(): Promise<string> {
  const tasks = await db.dailyTasks.toArray()
  tasks.sort((a, b) => a.date.localeCompare(b.date))
  return buildCsv(
    ['日期', '任务名称', '分类', '来源', '状态', '额外奖励', '完成时间', '是否补录'],
    tasks.map((t) => [
      t.date,
      t.name,
      t.category,
      t.source === 'fixed' ? '固定' : '临时',
      TASK_STATUS_LABELS[t.status] ?? t.status,
      t.completedExtraMinutes ?? t.rewardMinutesSnapshot,
      t.completedAt ?? '',
      yesNo(t.isBackfilled),
    ]),
  )
}

export async function buildDailySummaryCsv(): Promise<string> {
  const [summaries, records] = await Promise.all([
    db.dailySummaries.toArray(),
    db.dailyRecords.toArray(),
  ])
  const statusMap = new Map(records.map((r) => [r.date, r.dayStatus]))
  const dayBonusMap = new Map(records.map((r) => [r.date, r.dayBonusMinutes ?? 0]))
  summaries.sort((a, b) => a.date.localeCompare(b.date))
  return buildCsv(
    ['日期', '每日状态', '计划任务数', '完成任务数', '任务奖励分钟', '多任务额外奖励分钟', '当天奖励分钟', '总奖励分钟', '是否获星'],
    summaries.map((s) => {
      const dayBonus = dayBonusMap.get(s.date) ?? 0
      return [
        s.date,
        DAY_STATUS_META[statusMap.get(s.date) ?? 'normal'].label,
        s.taskCount,
        s.completedCount,
        s.taskMinutes,
        s.bonusMinutes - dayBonus,
        dayBonus,
        s.totalMinutes,
        yesNo(s.starEarned === 1),
      ]
    }),
  )
}

export async function buildStarTransactionsCsv(): Promise<string> {
  const txs = await db.starTransactions.toArray()
  txs.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
  return buildCsv(
    ['日期', '类型', '数量', '变动前余额', '变动后余额', '说明', '创建时间'],
    txs.map((t) => [
      t.date,
      TX_TYPE_LABELS[t.type] ?? t.type,
      t.amount,
      t.balanceBefore,
      t.balanceAfter,
      t.note,
      t.createdAt,
    ]),
  )
}

export async function buildRedemptionsCsv(): Promise<string> {
  const rows = await db.giftRedemptions.toArray()
  rows.sort((a, b) => a.redeemedAt.localeCompare(b.redeemedAt))
  return buildCsv(
    ['兑换时间', '礼物名称', '消耗星星', '备注'],
    rows.map((r) => [r.redeemedAt, r.giftNameSnapshot, r.starsSpent, r.note]),
  )
}

const CSV_FILES = [
  { name: '每日任务明细.csv', build: buildDailyTasksCsv },
  { name: '每日奖励汇总.csv', build: buildDailySummaryCsv },
  { name: '星星流水.csv', build: buildStarTransactionsCsv },
  { name: '礼物兑换历史.csv', build: buildRedemptionsCsv },
] as const

/** 一键导出全部数据（R18）：打包为 ZIP，内含 4 个 CSV */
export async function exportAllDataZip(): Promise<void> {
  const zip = new JSZip()
  for (const file of CSV_FILES) {
    zip.file(file.name, await file.build())
  }
  const blob = await zip.generateAsync({ type: 'blob' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `星愿数据-${todayKey()}.zip`
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}
