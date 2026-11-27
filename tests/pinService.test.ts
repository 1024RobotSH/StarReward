import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearPin,
  hasPin,
  isParentUnlocked,
  isValidPinFormat,
  lockParentSession,
  setPin,
  unlockParentSession,
  verifyPin,
} from '../src/services/pinService'

/**
 * 家长 PIN 服务测试（PRD 14.1 / R6）。
 * PIN 加盐哈希保存，不保存明文；验证数据在 localStorage。
 */

const store = new Map<string, string>()

beforeEach(() => {
  store.clear()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('PIN 格式', () => {
  it('仅接受 4 位数字', () => {
    expect(isValidPinFormat('1234')).toBe(true)
    expect(isValidPinFormat('123')).toBe(false)
    expect(isValidPinFormat('12345')).toBe(false)
    expect(isValidPinFormat('abcd')).toBe(false)
  })
})

describe('PIN 设置与验证（PRD 14.1）', () => {
  it('设置后不保存明文，只保存盐和哈希', async () => {
    await setPin('1234')
    const raw = store.get('starReward.parentPin')
    expect(raw).toBeTruthy()
    expect(raw).not.toContain('1234')
    const record = JSON.parse(raw!) as { salt: string; hash: string; iterations: number }
    expect(record.salt).toMatch(/^[0-9a-f]{32}$/)
    expect(record.hash).toMatch(/^[0-9a-f]{64}$/)
    expect(record.iterations).toBeGreaterThan(0)
    expect(hasPin()).toBe(true)
  })

  it('正确 PIN 验证通过，错误 PIN 拒绝', async () => {
    await setPin('5678')
    expect(await verifyPin('5678')).toBe(true)
    expect(await verifyPin('0000')).toBe(false)
    expect(await verifyPin('567')).toBe(false)
  })

  it('未设置 PIN 时验证返回 false', async () => {
    expect(hasPin()).toBe(false)
    expect(await verifyPin('1234')).toBe(false)
  })

  it('关闭 PIN 后不再要求验证', async () => {
    await setPin('1234')
    await clearPin()
    expect(hasPin()).toBe(false)
    expect(store.has('starReward.parentPin')).toBe(false)
  })
})

describe('家长模式会话（R6：10 分钟无操作自动失效）', () => {
  it('解锁后会话有效，主动锁定后失效', () => {
    expect(isParentUnlocked()).toBe(false)
    unlockParentSession()
    expect(isParentUnlocked()).toBe(true)
    lockParentSession()
    expect(isParentUnlocked()).toBe(false)
  })

  it('会话过期后自动失效', () => {
    unlockParentSession()
    // 模拟时间流逝：把过期时间改到过去
    store.set('starReward.parentSessionUntil', String(Date.now() - 1000))
    expect(isParentUnlocked()).toBe(false)
    expect(store.has('starReward.parentSessionUntil')).toBe(false) // 过期即清除
  })

  it('关闭 PIN 时同时锁定会话', async () => {
    await setPin('1234')
    unlockParentSession()
    await clearPin()
    expect(isParentUnlocked()).toBe(false)
  })
})
