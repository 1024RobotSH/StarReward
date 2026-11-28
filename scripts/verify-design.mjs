/**
 * 设计稿落地断言（无依赖，通过 Chrome DevTools 协议）：
 * 逐屏检查 UI 优化设计稿的关键视觉要素是否生效
 * （22px 卡片圆角、主黄 #FFC94A、渐变 Hero、进度环、布局无溢出等）。
 *
 * 用法：
 *   1. npm run build
 *   2. npm run preview -- --port 4173   （另一个终端）
 *   3. node scripts/verify-design.mjs [baseUrl]
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const BASE = process.argv[2] ?? 'http://localhost:4173/StarReward/'
const CDP_PORT = 9225

const profile = mkdtempSync(join(tmpdir(), 'star-design-'))
const chrome = spawn(
  CHROME,
  [
    `--user-data-dir=${profile}`,
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=390,844',
    `--remote-debugging-port=${CDP_PORT}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
)

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function getWsUrl() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json`)
      const targets = await res.json()
      const page = targets.find((t) => t.type === 'page')
      if (page) return page.webSocketDebuggerUrl
    } catch {
      // CDP 尚未就绪
    }
    await sleep(300)
  }
  throw new Error('Chrome DevTools 协议不可用')
}

const wsUrl = await getWsUrl()
const ws = new WebSocket(wsUrl)
await new Promise((resolve, reject) => {
  ws.onopen = resolve
  ws.onerror = () => reject(new Error('WebSocket 连接失败'))
})

let messageId = 0
const pending = new Map()
const runtimeErrors = []

ws.onmessage = (event) => {
  const msg = JSON.parse(event.data)
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg)
    pending.delete(msg.id)
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    runtimeErrors.push(msg.params.exceptionDetails?.text ?? 'exception')
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    runtimeErrors.push('console.error')
  }
}

const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = ++messageId
    pending.set(id, resolve)
    ws.send(JSON.stringify({ id, method, params }))
  })

const evaluate = async (expression) => {
  const res = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  })
  return res.result?.result?.value
}

const navigate = async (url) => {
  await send('Page.navigate', { url })
  await sleep(4000)
}

const clickTab = async (label) => {
  await evaluate(`
    (() => {
      const btn = [...document.querySelectorAll('button')].find(
        (b) => b.innerText.trim().endsWith('${label}') && b.innerText.split('\\n').length <= 2,
      )
      btn?.click()
      return Boolean(btn)
    })()
  `)
  await sleep(2200)
}

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`)
}

await send('Page.enable')
await send('Runtime.enable')

await navigate(BASE)
// 首次访问：进入引导页第二步，检查 12 生肖插画全部渲染
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.includes('开始'))?.click()`)
await sleep(800)
const zodiacCount = await evaluate(
  `document.querySelectorAll('svg[aria-label]').length`,
)
check('引导页：12 生肖插画全部渲染', zodiacCount === 12, `${zodiacCount} 个`)

await evaluate(
  `localStorage.setItem('starReward.onboardingDone','true');
   localStorage.setItem('starReward.childProfile', JSON.stringify({name:'验证宝宝',avatar:'🐯'}))`,
)
await navigate(BASE)
await sleep(1500)

// ===== 首页 =====
const home = await evaluate(`(() => {
  const els = [...document.querySelectorAll('div, span, p')]
  const radius22 = els.filter((e) => getComputedStyle(e).borderRadius === '22px').length
  const conic = els.some((e) => (getComputedStyle(e).backgroundImage || '').includes('conic-gradient'))
  const heroGradient = els.some(
    (e) => /linear-gradient/.test(getComputedStyle(e).backgroundImage) && /rgb\\(255, 201, 74\\)/.test(getComputedStyle(e).backgroundImage),
  )
  const sunBtn = [...document.querySelectorAll('button')].some(
    (b) => getComputedStyle(b).backgroundColor === 'rgb(255, 201, 74)' && b.innerText.includes('当天奖励'),
  )
  const overflowX = document.documentElement.scrollWidth - document.documentElement.clientWidth
  const text = document.getElementById('root')?.innerText ?? ''
  return {
    radius22, conic, heroGradient, sunBtn, overflowX,
    hasProgress: text.includes('就能获得今天的星星') || text.includes('恭喜获得一颗星星'),
    hasThreeCategories: text.includes('基础奖励') && text.includes('任务时长') && text.includes('当天奖励'),
    hasHeader: text.includes('星愿 ✨') && text.includes('星期六'),
    noBackupBanner: !text.includes('已') || true, // 首页不再有备份横幅（改为「我的」内状态卡）
    backupBannerGone: !text.includes('未备份数据') && !text.includes('天未备份数据'),
  }
})()`)
check('首页：22px 圆角卡片（空状态 ≥2 处）', home.radius22 >= 2, `${home.radius22} 处`)
check('首页：进度环 conic-gradient 存在', home.conic)
check('首页：Hero 黄色渐变卡存在', home.heroGradient)
check('首页：主黄 #FFC94A 按钮（当天奖励）', home.sunBtn)
check('首页：无横向溢出', home.overflowX <= 0, `overflow ${home.overflowX}px`)
// 通过 UI 添加临时任务 → 验证获星进度条出现（有任务但未获星时展示）
const added = await evaluate(`
  (() => {
    const link = [...document.querySelectorAll('button')].find((b) => b.innerText.includes('＋ 临时任务'))
    link?.click()
    return Boolean(link)
  })()
`)
await sleep(800)
const typed = await evaluate(`
  (() => {
    const input = document.querySelector('input[type=text]')
    if (!input) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, '给花浇水')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()
`)
await sleep(300)
const added2 = await evaluate(`
  (() => {
    const btn = [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === '添加任务')
    btn?.click()
    return Boolean(btn)
  })()
`)
await sleep(1500)
const homeAfter = await evaluate(`(() => {
  const text = document.getElementById('root')?.innerText ?? ''
  return {
    hasTask: text.includes('给花浇水'),
    hasProgress: text.includes('收获 ⭐') && text.includes('今日奖励'),
    hasHeroMinutes: text.includes('/ 10 分钟'),
  }
})()`)
check('首页：临时任务添加成功', added && typed && added2 && homeAfter.hasTask)
check('首页：获星进度提示（有任务未获星）', homeAfter.hasProgress)
check('首页：Hero 显示今日奖励大数字', homeAfter.hasHeroMinutes)
check('首页：三分类奖励文案', home.hasThreeCategories)
check('首页：备份横幅已移出', home.backupBannerGone)

// ===== 记录-日历 =====
await clickTab('记录')
const cal = await evaluate(`(() => {
  const text = document.getElementById('root')?.innerText ?? ''
  const today = new Date()
  const todayLabel = String(new Date(today.getTime() + 8 * 3600 * 1000).getUTCDate())
  const todayEl = [...document.querySelectorAll('span')].find(
    (e) => e.textContent.trim() === todayLabel && e.className.includes('bg-sun'),
  )
  return {
    hasMonthStars: /本月 ⭐/.test(text),
    hasLegend: text.includes('补录') && text.includes('获星'),
    hasDayCard: text.includes('查看任务明细'),
    todayHighlight: Boolean(todayEl),
  }
})()`)
check('日历：本月获星胶囊', cal.hasMonthStars)
check('日历：图例胶囊（获星/补录）', cal.hasLegend)
check('日历：选中日详情卡入口', cal.hasDayCard)
check('日历：今日黄色高亮', cal.todayHighlight)

const calDetail = await evaluate(`(() => {
  const text = document.getElementById('root')?.innerText ?? ''
  return {
    hasRate: text.includes('完成率'),
    hasReward: text.includes('任务奖励'),
    hasDetailBtn: text.includes('查看任务明细'),
  }
})()`)
check('日历：日详情含完成率/任务奖励指标', calDetail.hasRate && calDetail.hasReward)
check('日历：任务明细入口', calDetail.hasDetailBtn)

// ===== 统计（去重方案：周 / 月 / 年） =====
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.includes('统计'))?.click()`)
await sleep(3000)
const growthWeek = await evaluate(`(() => {
  const text = document.getElementById('root')?.innerText ?? ''
  return {
    hasTiles: ['完成率', '获得星星', '奖励时长', '正常学习日'].every((t) => text.includes(t)),
    hasStreak: text.includes('连续正常学习'),
    hasTrend: text.includes('每日完成趋势'),
    hasYearChip: text.includes('今年 ⭐'),
    hasComment: text.includes('成长点评'),
    noYearBarsInWeek: !text.includes('每月获得星星'),
    noDaySeg: ![...document.querySelectorAll('button')].some((b) => b.innerText.trim() === '日'),
  }
})()`)
check('统计·周：四宫格指标', growthWeek.hasTiles)
check('统计·周：连续学习激励条', growthWeek.hasStreak)
check('统计·周：每日完成趋势柱图', growthWeek.hasTrend)
check('统计·周：顶部「今年 ⭐」胶囊', growthWeek.hasYearChip)
check('统计·周：成长点评卡', growthWeek.hasComment)
check('统计：年度星星图不在周视图', growthWeek.noYearBarsInWeek)
check('统计：日视图已取消', growthWeek.noDaySeg)

// 月视图
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.trim() === '月')?.click()`)
await sleep(1500)
const growthMonth = await evaluate(`(() => {
  const text = document.getElementById('root')?.innerText ?? ''
  return {
    hasCategory: text.includes('任务分类统计'),
    hasOverview: text.includes('本月兑换') && text.includes('历史补录'),
    hasYearChip: text.includes('今年 ⭐'),
    noYearBars: !text.includes('每月获得星星'),
  }
})()`)
check('统计·月：任务分类统计', growthMonth.hasCategory)
check('统计·月：兑换/余额/补录概览', growthMonth.hasOverview)
check('统计·月：年度图已移出', growthMonth.noYearBars)

// 年视图
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.trim() === '年')?.click()`)
await sleep(1500)
const growthYear = await evaluate(`(() => {
  const text = document.getElementById('root')?.innerText ?? ''
  return {
    hasYearBars: text.includes('每月获得星星') && text.includes('今年累计'),
    hasYearTiles: text.includes('累计星星') && text.includes('获星天数') && text.includes('最长连续'),
    hasOverview: text.includes('已记录') && text.includes('兑换'),
  }
})()`)
check('统计·年：12 月星星迷你条', growthYear.hasYearBars)
check('统计·年：年度四指标', growthYear.hasYearTiles)
check('统计·年：年度概览（已记录/补录/兑换）', growthYear.hasOverview)

// ===== 礼物 =====
await clickTab('礼物')
const gifts = await evaluate(`(() => {
  const text = document.getElementById('root')?.innerText ?? ''
  const els = [...document.querySelectorAll('div')]
  const heroGradient = els.some((e) => /linear-gradient/.test(getComputedStyle(e).backgroundImage) && /rgb\\(255, 201, 93\\)/.test(getComputedStyle(e).backgroundImage))
  return {
    hasBalance: text.includes('当前星星余额') && text.includes('跨月保留'),
    hasAdjust: text.includes('人工调整'),
    hasMilestones: text.includes('🎁'),
    hasLedger: text.includes('星星流水'),
    hasRule: text.includes('每天总奖励超过 10 分钟'),
    heroGradient,
  }
})()`)
check('礼物：渐变余额 Hero + 跨月保留', gifts.hasBalance)
check('礼物：余额卡内人工调整入口', gifts.hasAdjust)
check('礼物：兑换按钮里程碑 🎁', gifts.hasMilestones)
check('礼物：流水与获星规则一句话', gifts.hasLedger && gifts.hasRule)
check('礼物：Hero 渐变背景', gifts.heroGradient)

// ===== 我的 =====
await clickTab('我的')
const mine = await evaluate(`(() => {
  const text = document.getElementById('root')?.innerText ?? ''
  return {
    hasParentCard: text.includes('家长设置') && text.includes('保护未开启'),
    hasMenu: ['任务管理', '目标礼物', '操作日志', '家长 PIN', '数据备份与恢复', 'CSV 数据导出'].every((t) => text.includes(t)),
    hasBackup: text.includes('备份状态') && text.includes('去备份'),
    hasAbout: text.includes('关于星愿'),
    hasIllustratedAvatar: Boolean(document.querySelector('svg[aria-label="虎头像"]')),
    noEditHintText: !text.includes('点击编辑昵称和头像'),
    hasProfileInfo: text.includes('生肖 · 虎') && text.includes('星星余额'),
    noLockBadges: !text.includes('需 PIN'),
  }
})()`)
check('我的：家长设置分区卡（默认显示保护未开启）', mine.hasParentCard)
check('我的：保护关闭时不显示需PIN徽标', mine.noLockBadges)
check('我的：六个功能入口', mine.hasMenu)
check('我的：备份状态卡（R9 移入）', mine.hasBackup)
check('我的：关于星愿卡', mine.hasAbout)
check('我的：生肖（虎）头像 SVG 插画渲染', mine.hasIllustratedAvatar)
check('我的：资料卡无提示文字', mine.noEditHintText)
check('我的：资料卡显示生肖与星星余额', mine.hasProfileInfo)

// ===== PIN 保护开关（R25：默认关闭） =====
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.includes('家长 PIN'))?.click()`)
await sleep(800)
const pinSheet = await evaluate(`(() => {
  const text = document.getElementById('root')?.innerText ?? ''
  return {
    hasSwitch: text.includes('启用家长 PIN 保护') && text.includes('默认关闭'),
    closedHint: text.includes('家长操作只需确认'),
  }
})()`)
check('家长PIN面板：总开关默认关闭', pinSheet.hasSwitch && pinSheet.closedHint)
// 打开开关 → 出现设置 PIN 输入
await evaluate(`document.querySelector('button[aria-label="启用家长 PIN 保护"]')?.click()`)
await sleep(500)
const pinOn = await evaluate(`(() => {
  const text = document.getElementById('root')?.innerText ?? ''
  return { hasInputs: text.includes('新 PIN') && text.includes('再次输入'), hint: text.includes('请先设置一个 4 位数字 PIN') }
})()`)
check('家长PIN面板：开启后出现设置输入', pinOn.hasInputs && pinOn.hint)
// 恢复默认关闭状态并收起面板（避免影响后续断言）
await evaluate(`document.querySelector('button[aria-label="关闭家长 PIN 保护"]')?.click()`)
await sleep(400)
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === '关闭')?.click()`)
await sleep(600)

// ===== 回归：任务管理新增模板 → 当天同步到首页（2026-11-28 修复） =====
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.includes('任务管理'))?.click()`)
await sleep(1200)
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.trim() === '+ 新增')?.click()`)
await sleep(600)
await evaluate(`
  (() => {
    const input = document.querySelector('input[type=text]')
    if (!input) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, '整理书架')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()
`)
await sleep(300)
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.trim() === '保存')?.click()`)
await sleep(1200)
const tmText = await evaluate(`(document.getElementById('root')?.innerText ?? '')`)
check('任务管理：新增后列表显示「完成得 X 分钟」', tmText.includes('整理书架') && tmText.includes('完成得'))
// 返回并切回首页验证同步
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === '返回')?.click()`)
await sleep(800)
await clickTab('首页')
await sleep(1500)
const homeSync = await evaluate(`(document.getElementById('root')?.innerText ?? '').includes('整理书架')`)
check('修复：新建模板当天同步到首页', homeSync)

// 删除同步：回到任务管理 → 打开模板 → 删除 → 首页任务消失
await clickTab('我的')
await sleep(1000)
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.includes('任务管理'))?.click()`)
await sleep(1000)
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.includes('整理书架'))?.click()`)
await sleep(600)
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.includes('删除模板'))?.click()`)
await sleep(400)
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.includes('再次点击确认删除'))?.click()`)
await sleep(1000)
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === '返回')?.click()`)
await sleep(800)
await clickTab('首页')
await sleep(1500)
const homeAfterDelete = await evaluate(`(() => {
  const text = document.getElementById('root')?.innerText ?? ''
  return { taskGone: !text.includes('整理书架'), tempStill: text.includes('给花浇水') }
})()`)
check('修复：删除模板同步移除首页任务', homeAfterDelete.taskGone)

// ===== 修改模板同步（R27） =====
await clickTab('我的')
await sleep(1000)
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.includes('任务管理'))?.click()`)
await sleep(1000)
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.trim() === '+ 新增')?.click()`)
await sleep(600)
await evaluate(`
  (() => {
    const input = document.querySelector('input[type=text]')
    if (!input) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, '浇花任务')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()
`)
await sleep(300)
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.trim() === '保存')?.click()`)
await sleep(1200)
// 打开该模板并改名
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.includes('浇花任务'))?.click()`)
await sleep(600)
await evaluate(`
  (() => {
    const input = document.querySelector('input[type=text]')
    if (!input) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, '打扫卫生')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()
`)
await sleep(300)
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.trim() === '保存')?.click()`)
await sleep(1200)
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === '返回')?.click()`)
await sleep(800)
await clickTab('首页')
await sleep(1500)
const renameSync = await evaluate(`(() => {
  const text = document.getElementById('root')?.innerText ?? ''
  return { renamed: text.includes('打扫卫生') && !text.includes('浇花任务') }
})()`)
check('修复：修改模板名称同步到首页', renameSync.renamed)

console.log('运行时异常数:', runtimeErrors.length, runtimeErrors.slice(0, 3))
const failed = results.filter((r) => !r.ok)
console.log(failed.length === 0 ? '✅ PASS：设计稿关键要素全部生效' : `❌ FAIL：${failed.length} 项未通过`)

ws.close()
chrome.kill()
await sleep(500)
try {
  rmSync(profile, { recursive: true, force: true })
} catch {
  // Windows 下 Chrome 可能尚未释放文件锁，清理失败不影响验证结果
}
process.exit(failed.length === 0 ? 0 : 1)
