import { useEffect, useState } from 'react'
import { Sheet } from '../common/Sheet'
import { writeOperationLog } from '../../services/logService'
import {
  clearPin,
  hasPin,
  isPinEnabled,
  lockParentSession,
  setPin,
  setPinEnabled,
  verifyPin,
} from '../../services/pinService'

/**
 * 家长 PIN 设置面板（PRD 14.1 / R6 / R25）：
 * - 顶部总开关「启用家长 PIN 保护」，**默认关闭**（家长手机不给孩子操作时无需 PIN）。
 * - 开启后：进入「我的」、修改历史记录、兑换礼物等家长操作需验证 PIN。
 * - 关闭时已保存的 PIN 保留，重新开启立即生效；删除 PIN 会自动关闭保护。
 * - PIN 加盐哈希保存，不入备份。
 */

type Props = {
  open: boolean
  childId?: number
  onClose: () => void
}

type Mode = 'set' | 'change' | 'disable'

export function PinSettingsSheet({ open, childId, onClose }: Props) {
  const [enabled, setEnabled] = useState(false)
  const [mode, setMode] = useState<Mode>('set')
  const [currentPin, setCurrentPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [newPinAgain, setNewPinAgain] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) {
      setEnabled(isPinEnabled())
      setMode(hasPin() ? 'change' : 'set')
      setCurrentPin('')
      setNewPin('')
      setNewPinAgain('')
      setError('')
      setSuccess('')
    }
  }, [open])

  /** 总开关切换（不影响已保存的 PIN） */
  const toggleEnabled = (next: boolean) => {
    setEnabled(next)
    setPinEnabled(next)
    setError('')
    setSuccess('')
    setCurrentPin('')
    setNewPin('')
    setNewPinAgain('')
    if (next) {
      lockParentSession() // 开启保护时立即生效，需重新验证
      setMode(hasPin() ? 'change' : 'set')
      if (hasPin()) setSuccess('保护已开启，家长操作需验证 PIN ✓')
    } else {
      setSuccess('保护已关闭，已保存的 PIN 保留，可随时重新开启')
    }
  }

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
        setSuccess('家长 PIN 已设置，保护已开启 ✓')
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
        setPinEnabled(false)
        setEnabled(false)
        await writeOperationLog(childId, 'pin_disabled', 'ParentPin', null, null, { disabled: true })
        setSuccess('家长 PIN 已删除，保护已关闭')
        setMode('set')
      }
      setCurrentPin('')
      setNewPin('')
      setNewPinAgain('')
    } finally {
      setBusy(false)
    }
  }

  const pinInput = (label: string, value: string, onChange: (v: string) => void) => (
    <div className="mt-3">
      <label className="mb-1 block text-sm font-semibold">{label}</label>
      <input
        type="password"
        inputMode="numeric"
        maxLength={4}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        placeholder="4 位数字"
        className="w-full rounded-2xl border border-line bg-white px-4 py-3 text-center text-2xl tracking-[0.5em] text-cocoa shadow-sm outline-none placeholder:text-base placeholder:tracking-normal placeholder:text-cocoa/30"
      />
    </div>
  )

  return (
    <Sheet open={open} title="家长 PIN" onClose={onClose}>
      {/* 总开关（R25：默认关闭） */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 shadow-sm">
        <span className="min-w-0">
          <b className="block text-sm">启用家长 PIN 保护</b>
          <span className="block text-xs text-cocoa/60">
            {enabled ? '家长操作需验证 PIN' : '默认关闭，家长操作无需 PIN'}
          </span>
        </span>
        <button
          type="button"
          onClick={() => toggleEnabled(!enabled)}
          className={`h-7 w-12 shrink-0 rounded-full transition-colors ${enabled ? 'bg-sun' : 'bg-cocoa/20'}`}
          aria-pressed={enabled}
          aria-label={enabled ? '关闭家长 PIN 保护' : '启用家长 PIN 保护'}
        >
          <span
            className={`block h-5 w-5 translate-y-1 rounded-full bg-white shadow transition-transform ${
              enabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {enabled ? (
        <>
          {mode === 'set' && (
            <>
              <p className="mt-3 text-sm text-cocoa/60">
                开启保护后，进入「我的」、修改历史记录、兑换礼物等操作需要验证 PIN。请先设置一个 4 位数字 PIN。
              </p>
              {pinInput('新 PIN', newPin, setNewPin)}
              {pinInput('再次输入', newPinAgain, setNewPinAgain)}
            </>
          )}

          {mode === 'change' && (
            <>
              <p className="mt-3 text-sm text-cocoa/60">
                保护已开启。可修改或删除已保存的 PIN。
              </p>
              {pinInput('当前 PIN', currentPin, setCurrentPin)}
              {pinInput('新 PIN', newPin, setNewPin)}
              {pinInput('再次输入新 PIN', newPinAgain, setNewPinAgain)}
            </>
          )}

          {mode === 'disable' && (
            <>
              <p className="mt-3 text-sm text-cocoa/60">删除 PIN 后，保护将自动关闭。</p>
              {pinInput('当前 PIN', currentPin, setCurrentPin)}
            </>
          )}

          {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}
          {success && <p className="mt-2 text-sm text-green-700">{success}</p>}

          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy}
            className="mt-4 w-full rounded-full bg-sun py-3 font-bold text-[#5B3E12] shadow-[0_3px_0_#E3A52E] disabled:opacity-50"
          >
            {mode === 'set' ? '设置 PIN' : mode === 'change' ? '修改 PIN' : '删除 PIN'}
          </button>

          {mode !== 'set' && (
            <button
              type="button"
              onClick={() => setMode(mode === 'change' ? 'disable' : 'change')}
              className="mt-2 w-full rounded-full bg-white py-2.5 text-sm font-bold text-cocoa/60 shadow-sm"
            >
              {mode === 'change' ? '删除家长 PIN' : '返回修改 PIN'}
            </button>
          )}
        </>
      ) : (
        <p className="mt-3 text-sm text-cocoa/60">
          保护关闭时，家长操作只需确认，无需输入 PIN
          {hasPin() && '；已保存的 PIN 保留，重新开启后立即生效'}。
        </p>
      )}

      <p className="mt-3 text-xs text-cocoa/50">
        PIN 加盐哈希保存，不写入备份文件。忘记 PIN 时：关闭保护即可继续使用，或清空应用数据 → 导入最近备份 → 重新设置 PIN。
      </p>
    </Sheet>
  )
}
