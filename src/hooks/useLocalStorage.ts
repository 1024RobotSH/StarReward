import { useState } from 'react'

/**
 * localStorage 状态钩子。
 * Phase 1 演示期使用；Phase 2 起业务数据迁移到 IndexedDB。
 */
export function useLocalStorage<T>(key: string, initialValue: T): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = window.localStorage.getItem(key)
      return raw === null ? initialValue : (JSON.parse(raw) as T)
    } catch {
      return initialValue
    }
  })

  const setStored = (next: T) => {
    setValue(next)
    try {
      window.localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // 写入失败（如隐私模式）时静默忽略，仅保留内存状态
    }
  }

  return [value, setStored]
}
