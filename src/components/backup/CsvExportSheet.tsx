import { useState } from 'react'
import { Sheet } from '../common/Sheet'
import {
  buildDailySummaryCsv,
  buildDailyTasksCsv,
  buildRedemptionsCsv,
  buildStarTransactionsCsv,
  downloadCsv,
} from '../../services/backupService'
import { todayKey } from '../../utils/dateKey'

/**
 * CSV 导出面板（R10）：四类报表，UTF-8 带 BOM，Excel 打开中文不乱码。
 */

type Props = {
  open: boolean
  onClose: () => void
}

export function CsvExportSheet({ open, onClose }: Props) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const items = [
    { emoji: '📋', label: '每日任务明细', file: 'daily-tasks', build: buildDailyTasksCsv },
    { emoji: '📊', label: '每日奖励汇总', file: 'daily-summary', build: buildDailySummaryCsv },
    { emoji: '⭐', label: '星星流水', file: 'star-transactions', build: buildStarTransactionsCsv },
    { emoji: '🎁', label: '礼物兑换历史', file: 'gift-redemptions', build: buildRedemptionsCsv },
  ]

  const handleExport = async (item: (typeof items)[number]) => {
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      const content = await item.build()
      downloadCsv(`star-reward-${item.file}-${todayKey()}.csv`, content)
      setMessage(`✅ 已导出「${item.label}」`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} title="CSV 数据导出" onClose={onClose}>
      <p className="text-sm text-cocoa/60">
        导出为 CSV 文件（UTF-8 带 BOM），可用 Excel 打开查看（R10）。
      </p>
      <div className="mt-3 flex flex-col gap-2">
        {items.map((item) => (
          <button
            key={item.file}
            type="button"
            onClick={() => void handleExport(item)}
            disabled={busy}
            className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 text-left shadow-sm disabled:opacity-50"
          >
            <span className="text-xl">{item.emoji}</span>
            <span className="flex-1 text-sm font-semibold">{item.label}</span>
            <span className="text-xs text-cocoa/40">导出</span>
          </button>
        ))}
      </div>
      {message && <p className="mt-3 text-sm text-green-700">{message}</p>}
    </Sheet>
  )
}
