import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Sheet } from '../common/Sheet'
import { getStarBalance, manualAdjustStars } from '../../services/starService'

/**
 * 星星人工调整面板（PRD 7.5）：
 * 每次调整写入流水并记录原因；扣减可能产生负余额时要求家长二次确认（PRD 12.2）。
 */

type Props = {
  open: boolean
  childId?: number
  onClose: () => void
}

export function StarAdjustSheet({ open, childId, onClose }: Props) {
  const balance = useLiveQuery(
    () => (childId !== undefined ? getStarBalance(childId) : undefined),
    [childId],
  )
  const [mode, setMode] = useState<'add' | 'deduct'>('add')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [negativeArmed, setNegativeArmed] = useState(false)
  const [saving, setSaving] = useState(false)

  const numeric = Number(amount)
  const validAmount = Number.isFinite(numeric) && numeric > 0
  const delta = mode === 'add' ? numeric : -numeric
  const afterBalance = balance !== undefined && validAmount ? balance + delta : balance
  const wouldGoNegative = afterBalance !== undefined && afterBalance < 0
  const canSave =
    validAmount && reason.trim().length > 0 && (!wouldGoNegative || negativeArmed) && !saving

  const save = async () => {
    if (childId === undefined || !canSave) return
    setSaving(true)
    try {
      await manualAdjustStars(childId, { amount: delta, reason: reason.trim() })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} title="星星人工调整" onClose={onClose}>
      <p className="mb-2 text-sm">
        当前余额：<span className="font-bold">⭐ {balance ?? '…'} 颗</span>
      </p>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setMode('add')}
          className={`flex-1 rounded-2xl py-2.5 text-sm font-bold shadow-sm ${
            mode === 'add' ? 'bg-softgreen text-green-700' : 'bg-white text-cocoa/60'
          }`}
        >
          ➕ 增加
        </button>
        <button
          type="button"
          onClick={() => setMode('deduct')}
          className={`flex-1 rounded-2xl py-2.5 text-sm font-bold shadow-sm ${
            mode === 'deduct' ? 'bg-softpink text-rose-600' : 'bg-white text-cocoa/60'
          }`}
        >
          ➖ 扣减
        </button>
      </div>

      <p className="mt-3 mb-1 text-sm font-semibold">数量（颗）</p>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        value={amount}
        onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 3))}
        placeholder="1"
        className="w-full rounded-2xl bg-white px-4 py-3 text-cocoa shadow-sm outline-none placeholder:text-cocoa/40"
      />

      <p className="mt-3 mb-1 text-sm font-semibold">调整原因（必填，写入流水）</p>
      <input
        type="text"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="例如：补偿 / 修正错误记录"
        className="w-full rounded-2xl bg-white px-4 py-3 text-cocoa shadow-sm outline-none placeholder:text-cocoa/40"
      />

      {afterBalance !== undefined && (
        <p className="mt-3 text-sm">
          调整后余额：<span className="font-bold">⭐ {afterBalance} 颗</span>
          {wouldGoNegative && (
            <>
              <span className="mt-1 block text-rose-600">
                ⚠️ 调整后余额为负。负余额需要家长确认（PRD 12.2），建议先补回星星。
              </span>
              <button
                type="button"
                onClick={() => setNegativeArmed((v) => !v)}
                className={`mt-2 w-full rounded-2xl py-2.5 text-sm font-bold shadow-sm ${
                  negativeArmed ? 'bg-rose-500 text-white' : 'bg-white text-rose-600'
                }`}
              >
                {negativeArmed ? '✓ 已确认接受负余额' : '确认接受负余额'}
              </button>
            </>
          )}
        </p>
      )}

      <button
        type="button"
        onClick={() => void save()}
        disabled={!canSave}
        className="mt-4 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow disabled:opacity-50"
      >
        确认调整
      </button>
    </Sheet>
  )
}
