/**
 * 浏览器真机级验证脚本（无依赖，通过 Chrome DevTools 协议）：
 * 模拟"老用户"场景——localStorage 已标记完成首次引导，直接进入首页。
 * 该路径曾因 getDailyComment 在 liveQuery 上下文写库（ReadOnlyError）导致白屏。
 *
 * 用法：
 *   1. npm run build
 *   2. npm run preview -- --port 4173   （另一个终端）
 *   3. node scripts/verify-home.mjs [baseUrl]
 * 退出码 0 = 首页正常渲染且无运行时异常。
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const BASE = process.argv[2] ?? 'http://localhost:4173/StarReward/'
const CDP_PORT = 9223

const profile = mkdtempSync(join(tmpdir(), 'star-verify-'))
const chrome = spawn(
  CHROME,
  [
    `--user-data-dir=${profile}`,
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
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
  const res = await send('Runtime.evaluate', { expression, returnByValue: true })
  return res.result?.result?.value
}

const navigate = async (url) => {
  await send('Page.navigate', { url })
  await sleep(4500)
}

await send('Page.enable')
await send('Runtime.enable')

// 1. 首次访问：应显示引导页
await navigate(BASE)
const fresh = await evaluate(`document.getElementById('root')?.innerText?.slice(0, 40) ?? ''`)
console.log('[1] 首次访问(引导页):', JSON.stringify(fresh))

// 2. 模拟老用户：标记引导已完成 → 重新加载 → 直接进入首页（曾触发 ReadOnlyError 白屏的路径）
await evaluate(
  `localStorage.setItem('starReward.onboardingDone','true');
   localStorage.setItem('starReward.childProfile', JSON.stringify({name:'验证宝宝',avatar:'🦁'}))`,
)
await navigate(BASE)
await sleep(2000)
const home = await evaluate(`document.getElementById('root')?.innerText?.slice(0, 600) ?? ''`)
const hasFatal = home.includes('星愿加载失败')
console.log('[2] 老用户首页:', JSON.stringify(home))
console.log('[3] 运行时异常数:', runtimeErrors.length, runtimeErrors.slice(0, 3))

const passed =
  !hasFatal &&
  home.includes('今日任务') &&
  home.includes('基础奖励') &&
  home.includes('任务时长') &&
  home.includes('当天奖励') &&
  home.includes('记录') &&
  home.includes('我的') &&
  runtimeErrors.length === 0
console.log(passed ? '✅ PASS：首页正常渲染，无运行时异常' : '❌ FAIL')

ws.close()
chrome.kill()
await sleep(500)
try {
  rmSync(profile, { recursive: true, force: true })
} catch {
  // Windows 下 Chrome 可能尚未释放文件锁，清理失败不影响验证结果
}
process.exit(passed ? 0 : 1)
