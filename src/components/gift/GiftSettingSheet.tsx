import { useCallback, useEffect, useState } from 'react'
import { Sheet } from '../common/Sheet'
import type { GiftSettingRow } from '../../database/schema'
import {
  deactivateGiftTarget,
  GiftTargetError,
  listActiveGifts,
  MAX_ACTIVE_GIFTS,
  setGiftTarget,
  updateGiftTarget,
} from '../../services/giftService'
import { GIFT_EMOJIS } from '../../utils/constants'

/**
 * 目标礼物池设置面板（R30）：
 * 支持最多 6 个活跃目标，按所需星星升序展示；可新增、编辑、停用。
 */

type Props = {
  open: boolean
  childId?: number
  onClose: () => void
}

export function GiftSettingSheet({ open, childId, onClose }: Props) {
  const [gifts, setGifts] = useState<GiftSettingRow[]>([])
  const [editingId, setEditingId] = useState<number | null>(null)
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('🎁')
  const [targetStars, setTargetStars] = useState('30')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const resetForm = () => {
    setEditingId(null)
    setName('')
    setEmoji('🎁')
    setTargetStars('30')
    setError('')
  }

  const load = useCallback(async () => {
    if (childId === undefined) return
    setGifts(await listActiveGifts(childId))
  }, [childId])

  useEffect(() => {
    if (!open || childId === undefined) return
    resetForm()
    void load()
  }, [open, childId, load])

  const startEdit = (gift: GiftSettingRow) => {
    setEditingId(gift.id!)
    setName(gift.name)
    setEmoji(gift.image || '🎁')
    setTargetStars(String(gift.targetStars))
    setError('')
  }

  const atLimit = editingId === null && gifts.length >= MAX_ACTIVE_GIFTS

  const save = async () => {
    if (childId === undefined || saving) return
    const stars = Number(targetStars)
    if (!name.trim() || !Number.isFinite(stars) || stars < 1 || stars > 999) {
      setError('请填写礼物名称，星星数需在 1-999 之间')
      return
    }
    setSaving(true)
    setError('')
    try {
      const input = { name: name.trim(), emoji, targetStars: stars }
      if (editingId === null) {
        await setGiftTarget(childId, input)
      } else {
        await updateGiftTarget(childId, editingId, input)
      }
      await load()
      resetForm()
    } catch (err) {
      setError(err instanceof GiftTargetError ? err.message : '保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  const deactivate = async (giftId: number) => {
    if (childId === undefined || saving) return
    setSaving(true)
    setError('')
    try {
      await deactivateGiftTarget(childId, giftId)
      await load()
      if (editingId === giftId) resetForm()
    } catch (err) {
      setError(err instanceof GiftTargetError ? err.message : '停用失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} title="目标礼物池" onClose={onClose}>
      <p className="text-sm text-cocoa/60">
        可以同时设置多个目标礼物（最多 {MAX_ACTIVE_GIFTS} 个）。星星达到目标即可兑换，兑换后目标自动停用，剩余星星保留。
      </p>

      <div className="mt-3 flex flex-col gap-2">
        {gifts.length === 0 && (
          <p className="rounded-2xl bg-white/70 px-3 py-3 text-xs text-cocoa/50">
            还没有目标礼物，在下方添加第一个吧。
          </p>
        )}
        {gifts.map((gift) => (
          <div
            key={gift.id}
            className="flex items-center gap-2 rounded-2xl bg-white/80 px-3 py-2.5 shadow-sm"
          >
            <span className="text-xl">{gift.image || '🎁'}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{gift.name}</p>
              <p className="text-[11px] text-cocoa/50">{gift.targetStars} 颗星星</p>
            </div>
            <button
              type="button"
              onClick={() => startEdit(gift)}
              className="rounded-full bg-cream px-2.5 py-1 text-[11px] font-bold text-cocoa/70"
            >
              编辑
            </button>
            <button
              type="button"
              onClick={() => void deactivate(gift.id!)}
              disabled={saving}
              className="rounded-full bg-softpink px-2.5 py-1 text-[11px] font-bold text-[#B95C42] disabled:opacity-50"
            >
              停用
            </button>
          </div>
        ))}
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-white/60 p-3">
        <p className="text-sm font-bold">
          {editingId === null ? '新增目标' : '编辑目标'}
          <span className="ml-2 text-[11px] font-normal text-cocoa/50">
            {gifts.length}/{MAX_ACTIVE_GIFTS}
          </span>
        </p>

        <label className="mt-2 mb-1 block text-xs font-semibold">🎁 想要的礼物</label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="例如：积木玩具"
          className="w-full rounded-2xl bg-white px-4 py-2.5 text-cocoa shadow-sm outline-none placeholder:text-cocoa/40"
        />

        <p className="mt-2 mb-1 text-xs font-semibold">礼物图标</p>
        <div className="grid grid-cols-6 gap-1.5">
          {GIFT_EMOJIS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setEmoji(item)}
              className={`rounded-xl py-2 text-xl shadow-sm ${emoji === item ? 'bg-sun/70' : 'bg-white'}`}
            >
              {item}
            </button>
          ))}
        </div>

        <p className="mt-2 mb-1 text-xs font-semibold">目标星星数</p>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={999}
          value={targetStars}
          onChange={(e) => setTargetStars(e.target.value.replace(/\D/g, '').slice(0, 3))}
          className="w-full rounded-2xl bg-white px-4 py-2.5 text-cocoa shadow-sm outline-none"
        />

        {atLimit && (
          <p className="mt-2 text-xs font-semibold text-[#B95C42]">
            已达到 {MAX_ACTIVE_GIFTS} 个目标上限，请先停用一个目标。
          </p>
        )}
        {error && <p className="mt-2 text-xs font-semibold text-rose-600">{error}</p>}

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving || atLimit}
            className="flex-1 rounded-2xl bg-sun py-2.5 font-bold text-cocoa shadow disabled:opacity-60"
          >
            {saving ? '保存中…' : editingId === null ? '添加目标' : '保存修改'}
          </button>
          {editingId !== null && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-2xl bg-white px-4 py-2.5 font-bold text-cocoa/60 shadow-sm"
            >
              取消
            </button>
          )}
        </div>
      </div>

      <p className="mt-3 text-xs text-cocoa/50">
        设置目标不会影响星星余额；兑换只扣除该目标所需星星，多余部分自动留在账户中。
      </p>
    </Sheet>
  )
}
