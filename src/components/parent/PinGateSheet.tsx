import { useState } from 'react'
import { Sheet } from '../common/Sheet'
import { unlockParentSession, verifyPin } from '../../services/pinService'

/**
 * 家长 PIN 验证面板（PRD 14.2 / R6）：
 * 验证通过后解锁家长模式会话（10 分钟有效）。
 */

type Props = {
  open: boolean
  title?: string
  onSuccess: () => void
  onClose: () => void
}

export function PinGateSheet({ open, title = '家长确认', onSuccess, onClose }: Props) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (busy || pin.length !== 4) return
    setBusy(true)
    setError('')
    try {
      const ok = await verifyPin(pin)
      if (ok) {
        unlockParentSession()
        onSuccess()
      } else {
        setError('PIN 不正确，请重试')
        setPin('')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <p className="text-sm text-cocoa/60">请输入家长 PIN（4 位数字）</p>
      <input
        type="password"
        inputMode="numeric"
        maxLength={4}
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
        placeholder="••••"
        autoFocus
        className="mt-3 w-full rounded-2xl bg-white px-4 py-3 text-center text-2xl tracking-[0.5em] text-cocoa shadow-sm outline-none placeholder:text-cocoa/30"
      />
      {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}
      <button
        type="button"
        onClick={() => void submit()}
        disabled={busy || pin.length !== 4}
        className="mt-4 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow disabled:opacity-50"
      >
        确认
      </button>
    </Sheet>
  )
}
