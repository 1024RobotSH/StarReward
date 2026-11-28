/**
 * UI 截图验证脚本（无依赖，通过 Chrome DevTools 协议）：
 * 模拟老用户，对五个页面截图（首页/日历/统计/礼物/我的），供视觉检查。
 *
 * 用法：
 *   1. npm run build
 *   2. npm run preview -- --port 4173   （另一个终端）
 *   3. node scripts/verify-ui.mjs [baseUrl] [输出目录]
 */
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const BASE = process.argv[2] ?? 'http://localhost:4173/StarReward/'
const OUT = process.argv[3] ?? 'screenshots'
const CDP_PORT = 9224

mkdirSync(OUT, { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'star-ui-'))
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

const screenshot = async (name) => {
  const res = await send('Page.captureScreenshot', { format: 'png' })
  const { writeFileSync } = await import('node:fs')
  writeFileSync(join(OUT, name), Buffer.from(res.result.data, 'base64'))
  console.log('已截图:', name)
}

await send('Page.enable')
await send('Runtime.enable')

await send('Page.navigate', { url: BASE })
await sleep(4500)
// 老用户 + 预置数据：任务模板/任务/礼物目标，方便看真实布局
await evaluate(`localStorage.setItem('starReward.onboardingDone','true')`)
await send('Page.navigate', { url: BASE })
await sleep(2500)
await screenshot('01-home.png')

// 模拟完成 2 项任务：直接调用窗口内无 —— 改为点击完成按钮
const clicked = await evaluate(`
  (() => {
    const btns = [...document.querySelectorAll('button')]
    const done = btns.filter((b) => b.innerText.includes('完成 ✓'))
    done.slice(0, 2).forEach((b) => b.click())
    return done.length
  })()
`)
console.log('点击完成按钮数:', clicked)
await sleep(2500)
await screenshot('02-home-after.png')

// 记录-日历
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.trim() === '记录' || b.innerText.includes('记录'))?.click()`)
await sleep(2000)
await screenshot('03-calendar.png')

// 统计
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.includes('📊 统计') || b.innerText.trim() === '统计')?.click()`)
await sleep(3000)
await screenshot('04-growth.png')

// 礼物
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.includes('礼物'))?.click()`)
await sleep(2000)
await screenshot('05-gifts.png')

// 我的
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.innerText.trim() === '我的' || b.innerText.includes('我的'))?.click()`)
await sleep(2000)
await screenshot('06-mine.png')

console.log('运行时异常数:', runtimeErrors.length, runtimeErrors.slice(0, 3))

ws.close()
chrome.kill()
await sleep(500)
process.exit(0)
