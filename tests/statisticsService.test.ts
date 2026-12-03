import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../src/database/db'
import { getDailyComment, setParentComment, syncDailyComment } from '../src/services/commentService'
import {
  getFirstStarDate,
  getMonthBackfillCount,
  getMonthOverview,
  getPeriodInputs,
  getYearStats,
  getYearTrend,
} from '../src/services/statisticsService'
import { dateKeysBetween, weekRangeOf } from '../src/utils/calendar'
import { todayKey } from '../src/utils/dateKey'
import { getStarBalance } from '../src/services/starService'
import {
  addTempTask,
  deleteTask,
  ensureTasksThrough,
  setTaskStatus,
} from '../src/services/taskService'

/**
 * 统计/点评/补录服务集成测试（Phase 4）。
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

async function makeTemplate(childId: number, name = '测试任务'): Promise<number> {
  const id = await db.taskTemplates.add({
    childId,
    name,
    category: '生活',
    emoji: '📚',
    rewardMinutes: 0,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    enabled: true,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  })
  return id as number
}

beforeEach(async () => {
  db.close()
  await db.delete()
  await db.open()
})

describe('月历总览与统计输入', () => {
  it('getMonthOverview 返回有记录的日期及其统计', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    const overview = await getMonthOverview(childId, '2026-11')
    const day27 = overview.find((o) => o.dateKey === '2026-11-27')!
    expect(day27).toBeDefined()
    expect(day27.plannedCount).toBe(1)
    expect(day27.hasData).toBe(true)
  })

  it('getPeriodInputs 周为周一至周日（R2），且排除未来日期', async () => {
    const childId = await makeChild()
    const today = todayKey()
    const { start, end } = weekRangeOf(today)
    const inputs = await getPeriodInputs(childId, today, 'week')
    // 周一至周日范围,但未来日期不计入
    const expected = dateKeysBetween(start, end).filter((d) => d <= today)
    expect(inputs.map((i) => i.date)).toEqual(expected)
    expect(inputs[0].date).toBe(start)
  })
})

describe('历史补录（PRD 9.3）', () => {
  it('历史日期添加任务标记为补录并写入操作日志', async () => {
    const childId = await makeChild()
    await addTempTask(childId, '2026-11-20', { name: '补录浇花' })
    const tasks = await db.dailyTasks
      .where('[childId+date]')
      .equals([childId, '2026-11-20'])
      .toArray()
    expect(tasks).toHaveLength(1)
    expect(tasks[0].isBackfilled).toBe(true)
    const logs = await db.operationLogs.toArray()
    const log = logs.find((l) => l.action === 'backfill_task_add')!
    expect(log).toBeDefined()
    expect(log.date).toBe('2026-11-20') // 业务日期为补录目标日期
  })

  it('getMonthBackfillCount 统计补录任务数', async () => {
    const childId = await makeChild()
    await addTempTask(childId, '2026-11-20', { name: '补录浇花' })
    await addTempTask(childId, '2026-11-21', { name: '补录读书' })
    expect(await getMonthBackfillCount(childId, '2026-11')).toBe(2)
  })
})

describe('删除任务与星星修正', () => {
  it('删除已完成的临时任务触发获星反冲', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId, '任务A')
    await makeTemplate(childId, '任务B')
    await makeTemplate(childId, '任务C')
    await ensureTasksThrough(childId, '2026-11-27')
    const fixed = await db.dailyTasks
      .where('[childId+date]')
      .equals([childId, '2026-11-27'])
      .toArray()
    for (const task of fixed) await setTaskStatus(task.id!, 'done')
    expect(await getStarBalance(childId)).toBe(1)
    // 删除一项已完成任务(9 分钟) → 反冲
    const syncResult = await deleteTask(fixed[0].id!)
    expect(syncResult?.state).toBe('revoked')
    expect(await getStarBalance(childId)).toBe(0)
    const logs = await db.operationLogs.toArray()
    expect(logs.some((l) => l.action === 'task_delete' && l.date === '2026-11-27')).toBe(true)
  })
})

describe('家长点评（PRD 第十一章）', () => {
  it('自动点评随任务状态更新', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    const before = await getDailyComment(childId, '2026-11-27')
    expect(before.autoComment).toContain('💪')
    const [task] = await db.dailyTasks
      .where('[childId+date]')
      .equals([childId, '2026-11-27'])
      .toArray()
    await setTaskStatus(task.id!, 'done')
    const after = await getDailyComment(childId, '2026-11-27')
    expect(after.autoComment).toContain('🌟')
  })

  it('家长点评保留且优先展示，自动点评重算不覆盖', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    await setParentComment(childId, '2026-11-27', '宝贝今天特别棒！')
    const [task] = await db.dailyTasks
      .where('[childId+date]')
      .equals([childId, '2026-11-27'])
      .toArray()
    await setTaskStatus(task.id!, 'done')
    const comment = await getDailyComment(childId, '2026-11-27')
    expect(comment.parentComment).toBe('宝贝今天特别棒！')
    expect(comment.autoComment).toContain('🌟')
    const logs = await db.operationLogs.toArray()
    expect(logs.some((l) => l.action === 'parent_comment_edit')).toBe(true)
  })

  it('getDailyComment 只读：不写库（liveQuery 兼容，修复 ReadOnlyError）', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    await getDailyComment(childId, '2026-11-27')
    expect(await db.dailyComments.count()).toBe(0)
  })

  it('syncDailyComment 在 liveQuery 之外持久化自动点评', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId)
    await ensureTasksThrough(childId, '2026-11-27')
    await syncDailyComment(childId, '2026-11-27')
    const row = await db.dailyComments
      .where('[childId+date]')
      .equals([childId, '2026-11-27'])
      .first()
    expect(row?.autoComment).toContain('💪')
    expect(await db.dailyComments.count()).toBe(1)
  })
})

describe('年度趋势（PRD 10.4）', () => {
  it('获星月份计入趋势点', async () => {
    const childId = await makeChild('2026-11-26')
    await makeTemplate(childId, '任务A')
    await makeTemplate(childId, '任务B')
    await makeTemplate(childId, '任务C')
    await ensureTasksThrough(childId, '2026-11-27')
    const tasks = await db.dailyTasks
      .where('[childId+date]')
      .equals([childId, '2026-11-27'])
      .toArray()
    for (const task of tasks) await setTaskStatus(task.id!, 'done')
    const trend = await getYearTrend(childId, '2026')
    // 2026 年返回 1 月至当前月；其他年份返回全年 12 个月
    const today = todayKey()
    const expectedMonths = today.startsWith('2026-') ? Number(today.slice(5, 7)) : 12
    expect(trend).toHaveLength(expectedMonths)
    const nov = trend.find((p) => p.monthKey === '2026-11')!
    expect(nov.stars).toBe(1)
    expect(nov.rate).toBe(100)
    expect(nov.minutes).toBe(11)
  })
})

describe('年度统计与首星（统计页去重方案 6.3）', () => {
  it('getYearStats 汇总累计星星/获星天数/正常学习日/最长连续', async () => {
    const childId = await makeChild('2026-11-25')
    await makeTemplate(childId, '任务A')
    await makeTemplate(childId, '任务B')
    await makeTemplate(childId, '任务C')
    await ensureTasksThrough(childId, '2026-11-27')
    const tasks = await db.dailyTasks
      .where('[childId+date]')
      .equals([childId, '2026-11-27'])
      .toArray()
    for (const task of tasks) await setTaskStatus(task.id!, 'done')
    const stats = await getYearStats(childId, '2026')
    expect(stats.totalStars).toBe(1)
    expect(stats.starDays).toBe(1)
    expect(stats.normalDays).toBe(2) // 11-26、11-27 均为有任务的正常学习日
    expect(stats.longestStreak).toBe(2)
    expect(stats.recordedDays).toBe(2)
    expect(stats.firstStarDate).toBe('2026-11-27')
    expect(stats.backfillCount).toBe(0)
    expect(stats.redemptionCount).toBe(0)
  })

  it('getYearStats 统计补录次数与年内兑换', async () => {
    const childId = await makeChild('2026-11-26')
    await addTempTask(childId, '2026-11-20', { name: '补录浇花' })
    await db.giftRedemptions.add({
      childId,
      giftId: 1,
      giftNameSnapshot: '积木玩具',
      starsSpent: 10,
      redeemedAt: '2026-11-27T10:00:00.000Z',
      status: 'confirmed',
      note: '',
      createdAt: '2026-11-27T10:00:00.000Z',
    })
    const stats = await getYearStats(childId, '2026')
    expect(stats.backfillCount).toBe(1)
    expect(stats.redemptionCount).toBe(1)
  })

  it('getFirstStarDate 返回区间内首颗获星日期，无星返回 null', async () => {
    const childId = await makeChild('2026-11-26')
    expect(await getFirstStarDate(childId, '2026-11-01', '2026-11-31')).toBeNull()
    await makeTemplate(childId, '任务A')
    await makeTemplate(childId, '任务B')
    await makeTemplate(childId, '任务C')
    await ensureTasksThrough(childId, '2026-11-27')
    const tasks = await db.dailyTasks
      .where('[childId+date]')
      .equals([childId, '2026-11-27'])
      .toArray()
    for (const task of tasks) await setTaskStatus(task.id!, 'done')
    expect(await getFirstStarDate(childId, '2026-11-01', '2026-11-31')).toBe('2026-11-27')
    expect(await getFirstStarDate(childId, '2026-10-01', '2026-10-31')).toBeNull()
  })
})
