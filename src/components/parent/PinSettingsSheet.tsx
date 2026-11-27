import { useEffect, useState } from 'react'
import { Sheet } from '../common/Sheet'
import { writeOperationLog } from '../../services/logService'
import { clearPin, hasPin, setPin, verifyPin } from '../../services/pinService'

/**
 * 家长 PIN 设置面板（PRD 14.1 / R6）：
 * 设置 / 修改 / 关闭 PIN。PIN 加盐哈希保存，不入备份。
 */

type Props = {
  open: boolean
  childId?: number
  onClose: () => void
}

type Mode = 'set' | 'change' | 'disable'

export function PinSettingsSheet({ open, childId, onClose }: Props) {
  const [mode, setMode] = useState<Mode>('set')
  const [currentPin, setCurrentPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [newPinAgain, setNewPinAgain] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) {
      setMode(hasPin() ? 'change' : 'set')
      setCurrentPin('')
      setNewPin('')
      setNewPinAgain('')
      setError('')
      setSuccess('')
    }
  }, [open])

  const submit = async () => {
    if (busy) return
    setError('')
    setSuccess('')
    setBusy(true)
    try {
      if (mode === 'set') {
        if (newPin !== newPinAgain) {
          setError('两次输入的 PIN 不一致')
          return
        }
        await setPin(newPin)
        await writeOperationLog(childId, 'pin_set', 'ParentPin', null, null, { set: true })
        setSuccess('家长 PIN 已设置 ✓')
        setMode('change')
      } else if (mode === 'change') {
        if (!(await verifyPin(currentPin))) {
          setError('当前 PIN 不正确')
          return
        }
        if (newPin !== newPinAgain) {
          setError('两次输入的新 PIN 不一致')
          return
        }
        await setPin(newPin)
        await writeOperationLog(childId, 'pin_change', 'ParentPin', null, null, { changed: true })
        setSuccess('家长 PIN 已修改 ✓')
      } else {
        if (!(await verifyPin(currentPin))) {
          setError('当前 PIN 不正确')
          return
        }
        await clearPin()
        await writeOperationLog(childId, 'pin_disabled', 'ParentPin', null, null, { disabled: true })
        setSuccess('家长 PIN 已关闭')
        setMode('set')
      }
      setCurrentPin('')
      setNewPin('')
      setNewPinAgain('')
    } finally {
      setBusy(false)
    }
  }

  const pinInput = (
    label: string,
    value: string,
    onChange: (v: string) => void,
  ) => (
    <div className="mt-3">
      <label className="mb-1 block text-sm font-semibold">{label}</label>
      <input
        type="password"
        inputMode="numeric"
        maxLength={4}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        placeholder="4 位数字"
        className="w-full rounded-2xl bg-white px-4 py-3 text-center text-2xl tracking-[0.5em] text-cocoa shadow-sm outline-none placeholder:text-base placeholder:tracking-normal placeholder:text-cocoa/30"
      />
    </div>
  )

  return (
    <Sheet open={open} title="家长 PIN" onClose={onClose}>
      {mode === 'set' && (
        <>
          <p className="text-sm text-cocoa/60">
            设置家长 PIN 后，进入家长设置、修改历史记录、兑换礼物等操作需要验证 PIN。
          </p>
          {pinInput('新 PIN', newPin, setNewPin)}
          {pinInput('再次输入', newPinAgain, setNewPinAgain)}
        </>
      )}

      {mode === 'change' && (
        <>
          {pinInput('当前 PIN', currentPin, setCurrentPin)}
          {pinInput('新 PIN', newPin, setNewPin)}
          {pinInput('再次输入新 PIN', newPinAgain, setNewPinAgain)}
        </>
      )}

      {mode === 'disable' && (
        <>
          <p className="text-sm text-cocoa/60">关闭 PIN 后，家长操作将仅靠确认弹窗保护。</p>
          {pinInput('当前 PIN', currentPin, setCurrentPin)}
        </>
      )}

      {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}
      {success && <p className="mt-2 text-sm text-green-700">{success}</p>}

      <button
        type="button"
        onClick={() => void submit()}
        disabled={busy}
        className="mt-4 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow disabled:opacity-50"
      >
        {mode === 'set' ? '设置 PIN' : mode === 'change' ? '修改 PIN' : '关闭 PIN'}
      </button>

      {mode !== 'set' && (
        <button
          type="button"
          onClick={() => setMode(mode === 'change' ? 'disable' : 'change')}
          className="mt-2 w-full rounded-2xl bg-white py-2.5 text-sm font-bold text-cocoa/60 shadow-sm"
        >
          {mode === 'change' ? '关闭家长 PIN' : '返回修改 PIN'}
        </button>
      )}

      <p className="mt-3 text-xs text-cocoa/50">
        PIN 加盐哈希保存，不写入备份文件。忘记 PIN 时：清空应用数据 → 导入最近备份 → 重新设置
        PIN（R6）。
      </p>
    </Sheet>
  )
}
