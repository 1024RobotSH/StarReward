import { createContext, useContext } from 'react'
import type { ChildProfileRow } from '../database/schema'

/**
 * 孩子档案全局 Context（R3 优化）：
 * 所有页面共享同一个 liveQuery 结果，Tab 切换时零延迟。
 * 在 App.tsx 中用 useLiveQuery 初始化，下游组件用 useChild() 消费。
 */
export const ChildProfileContext = createContext<ChildProfileRow | undefined>(undefined)

/** 消费全局孩子档案。在 Provider 外部使用会返回 undefined（未初始化）。 */
export function useChild(): ChildProfileRow | undefined {
  return useContext(ChildProfileContext)
}
