import { useState } from 'react'
import { Sheet } from '../common/Sheet'
import { exportAllDataZip } from '../../services/backupService'

/**
 * CSV 数据导出面板（2026-11-28 修订）：
 * 一键导出全部数据，打包为 ZIP（内含 4 个 CSV，UTF-8 带 BOM）。
 */

type Props = {
  open: boolean
  onClose: () => void
}

const INCLUDED_FILES = ['每日任务明细', '每日奖励汇总', '星星流水', '礼物兑换历史']

export function CsvExportSheet({ open, onClose }: Props) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const handleExport = async () => {
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      await exportAllDataZip()
      setMessage('✅ 已导出全部数据（ZIP 文件，内含 4 个 CSV，可用 Excel 打开）。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} title="CSV 数据导出" onClose={onClose}>
      <p className="text-sm text-cocoa/60">
        一键导出全部数据，打包为一个 ZIP 文件（UTF-8 带 BOM，Excel 可直接打开）。
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {INCLUDED_FILES.map((name) => (
          <span key={name} className="rounded-full bg-white px-3 py-1.5 text-xs text-cocoa/60 shadow-sm">
            {name}
          </span>
        ))}
      </div>
      <button
        type="button"
        onClick={() => void handleExport()}
        disabled={busy}
        className="mt-4 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow disabled:opacity-50"
      >
        {busy ? '导出中…' : '📦 一键导出全部数据'}
      </button>
      {message && <p className="mt-3 text-sm text-green-700">{message}</p>}
    </Sheet>
  )
}
