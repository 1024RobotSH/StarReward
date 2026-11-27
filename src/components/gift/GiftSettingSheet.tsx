import { useEffect, useState } from 'react'
import { Sheet } from '../common/Sheet'
import { getActiveGift, setGiftTarget } from '../../services/giftService'
import { GIFT_EMOJIS } from '../../utils/constants'

/**
 * 礼物目标设置面板（PRD 7.3 / R12）：
 * 设置新目标自动停用旧目标，不影响星星余额。
 */

type Props = {
  open: boolean
  childId?: number
  onClose: () => void
}

export function GiftSettingSheet({ open, childId, onClose }: Props) {
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('🎁')
  const [targetStars, setTargetStars] = useState('30')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open && childId !== undefined) {
      void getActiveGift(childId).then((gift) => {
        if (gift) {
          setName(gift.name)
          setEmoji(gift.image || '🎁')
          setTargetStars(String(gift.targetStars))
        }
      })
    }
  }, [open, childId])

  const save = async () => {
    if (childId === undefined || saving) return
    const stars = Number(targetStars)
    if (!name.trim() || !Number.isFinite(stars) || stars < 1 || stars > 999) return
    setSaving(true)
    try {
      await setGiftTarget(childId, { name: name.trim(), emoji, targetStars: stars })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} title="礼物目标设置" onClose={onClose}>
      <label className="mb-1 block text-sm font-semibold">🎁 想要的礼物</label>
      <input
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="例如：积木玩具"
        className="w-full rounded-2xl bg-white px-4 py-3 text-cocoa shadow-sm outline-none placeholder:text-cocoa/40"
      />

      <p className="mt-3 mb-1 text-sm font-semibold">礼物图标</p>
      <div className="grid grid-cols-4 gap-2">
        {GIFT_EMOJIS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setEmoji(item)}
            className={`rounded-2xl py-2.5 text-2xl shadow-sm ${emoji === item ? 'bg-sun/70' : 'bg-white'}`}
          >
            {item}
          </button>
        ))}
      </div>

      <p className="mt-3 mb-1 text-sm font-semibold">目标星星数</p>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={999}
        value={targetStars}
        onChange={(e) => setTargetStars(e.target.value.replace(/\D/g, '').slice(0, 3))}
        className="w-full rounded-2xl bg-white px-4 py-3 text-cocoa shadow-sm outline-none"
      />

      <p className="mt-3 text-xs text-cocoa/50">
        设置新目标会自动停用旧目标（R12）；星星余额不受影响，跨月不清零（PRD 7.4）
      </p>

      <button
        type="button"
        onClick={() => void save()}
        disabled={saving}
        className="mt-4 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow disabled:opacity-60"
      >
        保存目标
      </button>
    </Sheet>
  )
}
