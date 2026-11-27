import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../src/database/db'
import type { TaskTemplateRow } from '../src/database/schema'
import { recalculateDay } from '../src/services/rewardService'
import {
  addTempTask,
  createTemplate,
  deleteTemplate,
  ensureTasksThrough,
  getOrCreateChildProfile,
  getTasksForDate,
  setDayBonus,
  setDayStatus,
  setTaskCompleted,
  updateTemplate,
} from '../src/services/taskService'

/**
 * 任务服务集成测试（fake-indexeddb，决议 R14）。
 * 覆盖 Phase 2 验收：生成幂等、补生成、星期过滤、快照保护、
 * 完成/撤销确定性、恰好 10 分钟边界、临时任务参与、状态不影响任务。
 */

const FIXED_NOW = '2026-11-01T00:00:00.000Z'

async function makeChild(generatedThrough = '2026-11-24'): Promise<number> {
  const id = await db.childProfiles.add({
    name: '测试宝宝',
    avatar: '🦁',
    generatedThrough,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  })
  return id as number
}

async function makeTemplate(childId: number, overrides: Partial<TaskTemplateRow> = {}): Promise<number> {
  const id = await db.taskTemplates.add({
    childId,
    name: '测试任务',
    category: '生活',
    emoji: '📚',
    baseReward: 2,
    extraReward: 0,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    enabled: true,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
    ...overrides,
  })
  return id as number
}

beforeEach(async () => {
  db.close()
  await db.delete()
  await db.open()
})

describe('固定任务生成（R3）', () => {
  it('按星期生成：周五模板只在周五生成任务', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId, { weekdays: [4] })
    await ensureTasksThrough(childId, '2026-11-28')
    expect(await getTasksForDate(childId, '2026-11-27')).toHaveLength(1) // 周五
    expect(await getTasksForDate(childId, '2026-11-28')).toHaveLength(0) // 周六
  })

  it('重复生成不产生重复任务（幂等）', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    await ensureTasksThrough(childId, '2026-11-27')
    expect(await getTasksForDate(childId, '2026-11-27')).toHaveLength(1)
  })

  it('补生成覆盖未打开 App 的日期', async () => {
    const childId = await makeChild('2026-11-25')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    expect(await getTasksForDate(childId, '2026-11-26')).toHaveLength(1)
    expect(await getTasksForDate(childId, '2026-11-27')).toHaveLength(1)
    expect(await getTasksForDate(childId, '2026-11-25')).toHaveLength(0)
  })

  it('模板创建前的日期不生成任务（不穿越）', async () => {
    const childId = await makeChild('2026-10-19')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    expect(await getTasksForDate(childId, '2026-10-31')).toHaveLength(0)
    expect(await getTasksForDate(childId, '2026-11-01')).toHaveLength(1)
  })

  it('禁用模板不参与生成', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId, { enabled: false })
    await ensureTasksThrough(childId, '2026-11-27')
    expect(await getTasksForDate(childId, '2026-11-27')).toHaveLength(0)
  })
})

describe('奖励快照（PRD 5.4）', () => {
  it('模板修改不影响已生成任务与历史奖励', async () => {
    const childId = await makeChild('2026-11-26')
    const templateId = await makeTemplate(childId, { extraReward: 0 })
    await ensureTasksThrough(childId, '2026-11-27')
    await updateTemplate(templateId, { extraReward: 2 })
    const tasks = await getTasksForDate(childId, '2026-11-27')
    expect(tasks[0].extraRewardSnapshot).toBe(0)
    await setTaskCompleted(tasks[0].id!, true)
    const summary = await recalculateDay(childId, '2026-11-27')
    expect(summary.taskMinutes).toBe(2) // 仍按快照 2 分钟计算
  })

  it('删除模板不影响已生成任务', async () => {
    const childId = await makeChild('2026-11-26')
    const templateId = await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    await deleteTemplate(templateId)
    expect(await getTasksForDate(childId, '2026-11-27')).toHaveLength(1)
  })
})

describe('完成与撤销（PRD 6.4 / 19.1）', () => {
  it('完成 3 项各 2 分钟：11 分钟获星；撤销 1 项回到 9 分钟', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId, { name: '任务A' })
    await makeTemplate(childId, { name: '任务B' })
    await makeTemplate(childId, { name: '任务C' })
    await ensureTasksThrough(childId, '2026-11-27')
    const tasks = await getTasksForDate(childId, '2026-11-27')
    expect(tasks).toHaveLength(3)
    for (const task of tasks) await setTaskCompleted(task.id!, true)
    let summary = await recalculateDay(childId, '2026-11-27')
    expect(summary.totalMinutes).toBe(11)
    expect(summary.starEarned).toBe(1)
    await setTaskCompleted(tasks[0].id!, false)
    summary = await recalculateDay(childId, '2026-11-27')
    expect(summary.totalMinutes).toBe(9)
    expect(summary.starEarned).toBe(0)
  })

  it('总奖励恰好 10 分钟不获星（严格大于）', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId, { name: '任务A', extraReward: 0 }) // 2 分钟
    await makeTemplate(childId, { name: '任务B', extraReward: 1 }) // 3 分钟
    await ensureTasksThrough(childId, '2026-11-27')
    const tasks = await getTasksForDate(childId, '2026-11-27')
    for (const task of tasks) await setTaskCompleted(task.id!, true)
    const summary = await recalculateDay(childId, '2026-11-27')
    expect(summary.totalMinutes).toBe(10)
    expect(summary.starEarned).toBe(0)
  })

  it('重复切换同一任务结果确定（不随点击次数累计）', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    const [task] = await getTasksForDate(childId, '2026-11-27')
    await setTaskCompleted(task.id!, true)
    await setTaskCompleted(task.id!, false)
    await setTaskCompleted(task.id!, true)
    const summary = await recalculateDay(childId, '2026-11-27')
    expect(summary.completedCount).toBe(1)
    expect(summary.totalMinutes).toBe(2)
  })
})

describe('临时任务（PRD 5.1）', () => {
  it('临时任务与固定任务同样参与计算', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    const tempId = await addTempTask(childId, '2026-11-27', { name: '帮妈妈浇花', extraReward: 0 })
    const all = await getTasksForDate(childId, '2026-11-27')
    const fixed = all.find((t) => t.source === 'fixed')!
    await setTaskCompleted(fixed.id!, true)
    await setTaskCompleted(tempId, true)
    const summary = await recalculateDay(childId, '2026-11-27')
    expect(summary.completedCount).toBe(2)
    expect(summary.bonusMinutes).toBe(5)
  })
})

describe('每日状态（R3/R11）', () => {
  it('状态变更不删除任务、不撤销奖励', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    const before = await getTasksForDate(childId, '2026-11-27')
    await setDayStatus(childId, '2026-11-27', 'sick')
    const after = await getTasksForDate(childId, '2026-11-27')
    expect(after).toEqual(before)
    const record = await db.dailyRecords
      .where('[childId+date]')
      .equals([childId, '2026-11-27'])
      .first()
    expect(record?.dayStatus).toBe('sick')
  })
})

describe('孩子档案与模板', () => {
  it('并发调用只创建一个孩子档案', async () => {
    const [a, b] = await Promise.all([
      getOrCreateChildProfile('宝宝', '🦁'),
      getOrCreateChildProfile('宝宝', '🦁'),
    ])
    expect(a.id).toBe(b.id)
    expect(await db.childProfiles.count()).toBe(1)
  })

  it('createTemplate 使用统一基础奖励常量（PRD 21.3）', async () => {
    const childId = await makeChild()
    const id = await createTemplate(childId, {
      name: '新任务',
      category: '生活',
      emoji: '🥣',
      extraReward: 1,
      weekdays: [0, 1],
      enabled: true,
    })
    const template = await db.taskTemplates.get(id)
    expect(template?.baseReward).toBe(2)
    expect(template?.extraReward).toBe(1)
  })
})

describe('当天整体奖励（R17）', () => {
  it('完成 1 项任务 + 当天奖励 10 分钟 = 12 分钟 → 获星', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    const syncResult = await setDayBonus(childId, '2026-11-27', 10)
    expect(syncResult?.state).toBe('none')
    const [task] = await getTasksForDate(childId, '2026-11-27')
    const earned = await setTaskCompleted(task.id!, true)
    expect(earned?.state).toBe('earned')
    const summary = await recalculateDay(childId, '2026-11-27')
    expect(summary.totalMinutes).toBe(12)
    expect(summary.bonusMinutes).toBe(10)
  })

  it('未完成任务时当天奖励不计入', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    await setDayBonus(childId, '2026-11-27', 15)
    const summary = await recalculateDay(childId, '2026-11-27')
    expect(summary.totalMinutes).toBe(0)
    expect(summary.starEarned).toBe(0)
  })

  it('调低当天奖励导致不达标时反冲获星', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    const [task] = await getTasksForDate(childId, '2026-11-27')
    await setTaskCompleted(task.id!, true) // 2 分钟，未获星
    const earned = await setDayBonus(childId, '2026-11-27', 9) // 2+9=11 → 获星
    expect(earned?.state).toBe('earned')
    const revoked = await setDayBonus(childId, '2026-11-27', 8) // 2+8=10 → 反冲
    expect(revoked?.state).toBe('revoked')
  })

  it('设置当天奖励写入操作日志', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    await setDayBonus(childId, '2026-11-27', 5)
    const logs = await db.operationLogs.toArray()
    expect(logs.some((l) => l.action === 'day_bonus_set' && l.date === '2026-11-27')).toBe(true)
  })
})
