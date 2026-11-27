/**
 * 家长 PIN 服务（PRD 14.1 + 补充决议 R6）
 *
 * - PIN 使用随机盐 + PBKDF2-SHA256 哈希保存，不保存明文（PRD 14.1）。
 * - 验证数据保存在 localStorage，不进入 JSON 备份（R6：忘记 PIN 的恢复路径为
 *   清空应用数据 → 导入最近备份 → 重新设置 PIN）。
 * - PIN 是操作门槛，不是加密密钥的替代品（PRD 14.1）。
 * - 家长模式会话：验证通过后 10 分钟有效，无操作自动失效（R6）。
 */

const PIN_KEY = 'starReward.parentPin'
const SESSION_KEY = 'starReward.parentSessionUntil'

export const SESSION_TTL_MS = 10 * 60 * 1000
export const PIN_LENGTH = 4
const PBKDF2_ITERATIONS = 100_000

type PinRecord = { salt: string; hash: string; iterations: number }

const encoder = new TextEncoder()

function storage(): Storage | undefined {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

function readPinRecord(): PinRecord | null {
  const s = storage()
  if (!s) return null
  try {
    const raw = s.getItem(PIN_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PinRecord
    if (
      typeof parsed.salt !== 'string' ||
      typeof parsed.hash !== 'string' ||
      typeof parsed.iterations !== 'number'
    ) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function derive(pin: string, saltHex: string, iterations: number): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const saltBytes = new Uint8Array(saltHex.match(/.{2}/g)!.map((h) => parseInt(h, 16)))
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
    keyMaterial,
    256,
  )
  return bytesToHex(new Uint8Array(bits))
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4}$/.test(pin)
}

/** 是否已设置家长 PIN */
export function hasPin(): boolean {
  return readPinRecord() !== null
}

/** 设置（或覆盖）家长 PIN */
export async function setPin(pin: string): Promise<void> {
  if (!isValidPinFormat(pin)) throw new Error('PIN 必须为 4 位数字')
  const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)))
  const hash = await derive(pin, salt, PBKDF2_ITERATIONS)
  storage()?.setItem(PIN_KEY, JSON.stringify({ salt, hash, iterations: PBKDF2_ITERATIONS }))
}

/** 验证家长 PIN */
export async function verifyPin(pin: string): Promise<boolean> {
  const record = readPinRecord()
  if (!record) return false
  const hash = await derive(pin, record.salt, record.iterations)
  return hash === record.hash
}

/** 关闭 PIN（同时锁定会话） */
export async function clearPin(): Promise<void> {
  storage()?.removeItem(PIN_KEY)
  lockParentSession()
}

/** 家长模式会话是否有效（R6：10 分钟无操作自动失效） */
export function isParentUnlocked(): boolean {
  const s = storage()
  if (!s) return false
  const raw = s.getItem(SESSION_KEY)
  if (!raw) return false
  const until = Number(raw)
  if (!Number.isFinite(until)) return false
  if (Date.now() > until) {
    s.removeItem(SESSION_KEY)
    return false
  }
  return true
}

/** 验证通过后解锁会话（有效期 10 分钟） */
export function unlockParentSession(): void {
  storage()?.setItem(SESSION_KEY, String(Date.now() + SESSION_TTL_MS))
}

/** 主动锁定会话 */
export function lockParentSession(): void {
  storage()?.removeItem(SESSION_KEY)
}
