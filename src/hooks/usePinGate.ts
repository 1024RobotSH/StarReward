import { useCallback, useRef, useState } from 'react'
import { isPinGateActive } from '../services/pinService'

/**
 * PIN 门禁 Hook（R25）：统一 pendingOp + requireParent + gateOpen 的三段式模式。
 *
 * 用法：
 *   const { gateOpen, openGate, closeGate, requireParent, runPendingOp } = usePinGate()
 *   <PinGateSheet open={gateOpen} onSuccess={runPendingOp} onClose={closeGate} />
 */
export function usePinGate() {
  const [gateOpen, setGateOpen] = useState(false)
  const pendingOp = useRef<(() => void) | null>(null)

  const openGate = useCallback(() => setGateOpen(true), [])
  const closeGate = useCallback(() => {
    setGateOpen(false)
    pendingOp.current = null
  }, [])

  /** 家长操作门禁：PIN 保护开启时走弹窗，否则直接执行 */
  const requireParent = useCallback(
    (op: () => void) => {
      if (isPinGateActive()) {
        pendingOp.current = op
        openGate()
        return
      }
      op()
    },
    [openGate],
  )

  /** PinGateSheet 验证成功后执行挂起的操作并自动关闭弹窗 */
  const runPendingOp = useCallback(() => {
    setGateOpen(false)
    const op = pendingOp.current
    pendingOp.current = null
    if (op) op()
  }, [])

  return { gateOpen, openGate, closeGate, requireParent, runPendingOp }
}
