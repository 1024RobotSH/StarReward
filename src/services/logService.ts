import { db } from '../database/db'
import { todayKey } from '../utils/dateKey'

/**
 * 操作日志服务（PRD 12.2：删除或修改业务记录必须保留必要日志）。
 * 供各服务层与家长操作统一写入。
 */

const nowIso = () => new Date().toISOString()

export function toJson(value: unknown): string {
  return JSON.stringify(value ?? null)
}

export async function writeOperationLog(
  childId: number | undefined,
  action: string,
  entityType: string,
  entityId: number | null,
  before: unknown,
  after: unknown,
  /** 业务日期（补录操作传补录目标日期，PRD 9.3）；默认今天 */
  logDate: string = todayKey(),
): Promise<void> {
  if (childId === undefined) return
  await db.operationLogs.add({
    childId,
    date: logDate,
    action,
    entityType,
    entityId,
    before: toJson(before),
    after: toJson(after),
    createdAt: nowIso(),
  })
}
