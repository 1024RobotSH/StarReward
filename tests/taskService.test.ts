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
  setTaskStatus,
  syncTemplateForToday,
  updateTemplate,
} from '../src/services/taskService'
import { mondayIndexOf } from '../src/utils/calendar'
import { addDays, todayKey } from '../src/utils/dateKey'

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
    rewardMinutes: 0,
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
    const templateId = await makeTemplate(childId, { rewardMinutes: 2 })
    await ensureTasksThrough(childId, '2026-11-27')
    await updateTemplate(templateId, { rewardMinutes: 3 })
    const tasks = await getTasksForDate(childId, '2026-11-27')
    expect(tasks[0].rewardMinutesSnapshot).toBe(2)
    await setTaskStatus(tasks[0].id!, 'done')
    const summary = await recalculateDay(childId, '2026-11-27')
    // 基础 2 + 快照额外 2 = 4，模板后来改为 3 不影响已生成任务
    expect(summary.taskMinutes).toBe(4)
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
    for (const task of tasks) await setTaskStatus(task.id!, 'done')
    let summary = await recalculateDay(childId, '2026-11-27')
    expect(summary.totalMinutes).toBe(11)
    expect(summary.starEarned).toBe(1)
    await setTaskStatus(tasks[0].id!, 'pending')
    summary = await recalculateDay(childId, '2026-11-27')
    expect(summary.totalMinutes).toBe(9)
    expect(summary.starEarned).toBe(0)
  })

  it('总奖励恰好 10 分钟不获星（严格大于）', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId, { name: '任务A' })
    await makeTemplate(childId, { name: '任务B' })
    await ensureTasksThrough(childId, '2026-11-27')
    const tasks = await getTasksForDate(childId, '2026-11-27')
    // 完成时分别确认 2 分与 3 分：2+3+5 = 10
    await setTaskStatus(tasks[0].id!, 'done', 0)
    await setTaskStatus(tasks[1].id!, 'done', 1)
    const summary = await recalculateDay(childId, '2026-11-27')
    expect(summary.totalMinutes).toBe(10)
    expect(summary.starEarned).toBe(0)
  })

  it('重复切换同一任务结果确定（不随点击次数累计）', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    const [task] = await getTasksForDate(childId, '2026-11-27')
    await setTaskStatus(task.id!, 'done')
    await setTaskStatus(task.id!, 'pending')
    await setTaskStatus(task.id!, 'done')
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
    const tempId = await addTempTask(childId, '2026-11-27', { name: '帮妈妈浇花' })
    const all = await getTasksForDate(childId, '2026-11-27')
    const fixed = all.find((t) => t.source === 'fixed')!
    await setTaskStatus(fixed.id!, 'done')
    await setTaskStatus(tempId, 'done')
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
      rewardMinutes: 3,
      weekdays: [0, 1],
      enabled: true,
    })
    const template = await db.taskTemplates.get(id)
    expect(template?.rewardMinutes).toBe(3)
  })
})

describe('当天整体奖励（R17/R19：0-5 分钟）', () => {
  it('完成 1 项任务（2 分钟）+ 当天奖励 4 = 6 分钟 → 未获星', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    const syncResult = await setDayBonus(childId, '2026-11-27', 4)
    expect(syncResult?.state).toBe('none')
    const [task] = await getTasksForDate(childId, '2026-11-27')
    const earned = await setTaskStatus(task.id!, 'done')
    expect(earned?.state).toBe('none') // 2+4=6 未达 10
    const summary = await recalculateDay(childId, '2026-11-27')
    expect(summary.totalMinutes).toBe(6)
    const record = await db.dailyRecords
      .where('[childId+date]')
      .equals([childId, '2026-11-27'])
      .first()
    expect(record?.dayBonusMinutes).toBe(4)
  })

  it('未完成任务时当天奖励不计入', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    await setDayBonus(childId, '2026-11-27', 5)
    const summary = await recalculateDay(childId, '2026-11-27')
    expect(summary.totalMinutes).toBe(0)
    expect(summary.starEarned).toBe(0)
  })

  it('提高当天奖励可触发获星，调低则反冲', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId, { name: '任务A' })
    await makeTemplate(childId, { name: '任务B' })
    await makeTemplate(childId, { name: '任务C' })
    await ensureTasksThrough(childId, '2026-11-27')
    const tasks = await getTasksForDate(childId, '2026-11-27')
    await setTaskStatus(tasks[0].id!, 'done') // 2 分钟
    await setTaskStatus(tasks[1].id!, 'done') // 4+5=9，未获星
    const earned = await setDayBonus(childId, '2026-11-27', 5) // 9+5=14 → 获星
    expect(earned?.state).toBe('earned')
    const revoked = await setDayBonus(childId, '2026-11-27', 1) // 9+1=10 → 反冲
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

describe('新建/启用模板当天同步（2026-11-28 修复）', () => {
  const today = todayKey()
  const todayIdx = mondayIndexOf(today)

  it('createTemplate 立即生成今天的任务（星期匹配）', async () => {
    const childId = await makeChild(addDays(today, -1))
    const templateId = await createTemplate(childId, {
      name: '浇花',
      category: '生活',
      emoji: '🌱',
      rewardMinutes: 1,
      weekdays: [todayIdx],
      enabled: true,
    })
    const tasks = await getTasksForDate(childId, today)
    expect(tasks).toHaveLength(1)
    expect(tasks[0].sourceTemplateId).toBe(templateId)
    expect(tasks[0].rewardMinutesSnapshot).toBe(1)
    expect(tasks[0].status).toBe('pending')
    // 每日汇总同步更新
    const summary = await db.dailySummaries
      .where('[childId+date]')
      .equals([childId, today])
      .first()
    expect(summary?.taskCount).toBe(1)
  })

  it('星期不匹配今天时不生成', async () => {
    const childId = await makeChild(addDays(today, -1))
    await createTemplate(childId, {
      name: '浇花',
      category: '生活',
      emoji: '🌱',
      rewardMinutes: 0,
      weekdays: [(todayIdx + 1) % 7],
      enabled: true,
    })
    expect(await getTasksForDate(childId, today)).toHaveLength(0)
  })

  it('updateTemplate 启用模板后立即生成今天的任务', async () => {
    const childId = await makeChild(addDays(today, -1))
    const templateId = await makeTemplate(childId, { weekdays: [todayIdx], enabled: false })
    expect(await getTasksForDate(childId, today)).toHaveLength(0)
    await updateTemplate(templateId, { enabled: true })
    const tasks = await getTasksForDate(childId, today)
    expect(tasks).toHaveLength(1)
    expect(tasks[0].status).toBe('pending')
  })

  it('sync 幂等：重复调用不产生重复任务', async () => {
    const childId = await makeChild(addDays(today, -1))
    const templateId = await makeTemplate(childId, { weekdays: [todayIdx] })
    await syncTemplateForToday(templateId)
    await syncTemplateForToday(templateId)
    expect(await getTasksForDate(childId, today)).toHaveLength(1)
  })

  it('停用模板移除今天未完成的任务，保留已完成（R27）', async () => {
    const childId = await makeChild(addDays(today, -1))
    const templateId = await makeTemplate(childId, { weekdays: [todayIdx] })
    await syncTemplateForToday(templateId)
    await updateTemplate(templateId, { enabled: false })
    expect(await getTasksForDate(childId, today)).toHaveLength(0)
    // 已完成的保留
    const templateB = await makeTemplate(childId, { weekdays: [todayIdx], name: '任务B' })
    await syncTemplateForToday(templateB)
    const [taskB] = await getTasksForDate(childId, today)
    await setTaskStatus(taskB.id!, 'done')
    await updateTemplate(templateB, { enabled: false })
    const tasks = await getTasksForDate(childId, today)
    expect(tasks).toHaveLength(1)
    expect(tasks[0].status).toBe('done')
  })
})

describe('修改模板当天同步（R27）', () => {
  const today = todayKey()
  const todayIdx = mondayIndexOf(today)

  it('修改名称/图标/分类/奖励同步到今天的未完成任务', async () => {
    const childId = await makeChild(addDays(today, -1))
    const templateId = await makeTemplate(childId, {
      weekdays: [todayIdx],
      name: '整理床铺',
      emoji: '🛏️',
      category: '生活',
      rewardMinutes: 0,
    })
    await syncTemplateForToday(templateId)
    await updateTemplate(templateId, {
      name: '学习',
      emoji: '📚',
      category: '学习',
      rewardMinutes: 2,
    })
    const tasks = await getTasksForDate(childId, today)
    expect(tasks).toHaveLength(1)
    expect(tasks[0].name).toBe('学习')
    expect(tasks[0].emoji).toBe('📚')
    expect(tasks[0].category).toBe('学习')
    expect(tasks[0].rewardMinutesSnapshot).toBe(2)
    expect(tasks[0].status).toBe('pending')
  })

  it('修改已完成的任务不受影响（快照）', async () => {
    const childId = await makeChild(addDays(today, -1))
    const templateId = await makeTemplate(childId, { weekdays: [todayIdx], name: '整理床铺' })
    await syncTemplateForToday(templateId)
    const [task] = await getTasksForDate(childId, today)
    await setTaskStatus(task.id!, 'done')
    await updateTemplate(templateId, { name: '学习' })
    const tasks = await getTasksForDate(childId, today)
    expect(tasks[0].name).toBe('整理床铺') // 已完成任务保持原快照
  })

  it('调整星期移除今天后，今天的未完成任务被移除', async () => {
    const childId = await makeChild(addDays(today, -1))
    const templateId = await makeTemplate(childId, { weekdays: [todayIdx], name: '晨读' })
    await syncTemplateForToday(templateId)
    expect(await getTasksForDate(childId, today)).toHaveLength(1)
    await updateTemplate(templateId, { weekdays: [(todayIdx + 1) % 7] })
    expect(await getTasksForDate(childId, today)).toHaveLength(0)
  })

  it('调整星期包含今天后，当天任务被生成', async () => {
    const childId = await makeChild(addDays(today, -1))
    const templateId = await makeTemplate(childId, {
      weekdays: [(todayIdx + 1) % 7],
      name: '晨读',
    })
    expect(await getTasksForDate(childId, today)).toHaveLength(0)
    await updateTemplate(templateId, { weekdays: [todayIdx] })
    const tasks = await getTasksForDate(childId, today)
    expect(tasks).toHaveLength(1)
    expect(tasks[0].name).toBe('晨读')
  })

  it('修改历史日期任务不受影响（快照）', async () => {
    const childId = await makeChild('2026-11-25')
    const templateId = await makeTemplate(childId, { name: '整理床铺' }) // 每天
    await ensureTasksThrough(childId, '2026-11-27')
    await updateTemplate(templateId, { name: '学习' })
    const tasks = await getTasksForDate(childId, '2026-11-27')
    expect(tasks).toHaveLength(1)
    expect(tasks[0].name).toBe('整理床铺')
  })
})

describe('删除模板当天同步（R26）', () => {
  const today = todayKey()
  const todayIdx = mondayIndexOf(today)

  it('删除模板同步移除今天的未完成任务并重算汇总', async () => {
    const childId = await makeChild(addDays(today, -1))
    const templateId = await makeTemplate(childId, { weekdays: [todayIdx] })
    await syncTemplateForToday(templateId)
    expect(await getTasksForDate(childId, today)).toHaveLength(1)
    await deleteTemplate(templateId)
    expect(await getTasksForDate(childId, today)).toHaveLength(0)
    const summary = await db.dailySummaries
      .where('[childId+date]')
      .equals([childId, today])
      .first()
    expect(summary?.taskCount ?? 0).toBe(0)
  })

  it('删除模板保留今天已完成的任务（快照）', async () => {
    const childId = await makeChild(addDays(today, -1))
    const templateId = await makeTemplate(childId, { weekdays: [todayIdx] })
    await syncTemplateForToday(templateId)
    const [task] = await getTasksForDate(childId, today)
    await setTaskStatus(task.id!, 'done')
    await deleteTemplate(templateId)
    const tasks = await getTasksForDate(childId, today)
    expect(tasks).toHaveLength(1)
    expect(tasks[0].status).toBe('done')
  })

  it('删除模板保留历史日期任务（快照）', async () => {
    const childId = await makeChild('2026-11-25')
    const templateId = await makeTemplate(childId) // 每天
    await ensureTasksThrough(childId, '2026-11-27')
    await deleteTemplate(templateId)
    expect(await getTasksForDate(childId, '2026-11-27')).toHaveLength(1)
  })

  it('删除模板写入操作日志', async () => {
    const childId = await makeChild(addDays(today, -1))
    const templateId = await makeTemplate(childId, { weekdays: [todayIdx] })
    await deleteTemplate(templateId)
    const logs = await db.operationLogs.toArray()
    expect(logs.some((l) => l.action === 'template_delete')).toBe(true)
  })
})
