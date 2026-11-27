import { useRef, useState } from 'react'
import { Sheet } from '../common/Sheet'
import { useLocalStorage } from '../../hooks/useLocalStorage'
import {
  downloadBackup,
  exportBackup,
  restoreBackup,
  validateBackup,
  type BackupPayload,
} from '../../services/backupService'
import { writeOperationLog } from '../../services/logService'

/**
 * 数据备份与恢复面板（PRD 第十三章 + R7）：
 * - 导出完整 JSON 备份。
 * - 恢复为整体替换：先校验（格式/版本/字段/关联关系），恢复前自动导出当前数据备份。
 */

type Props = {
  open: boolean
  childId?: number
  onClose: () => void
}

export function BackupSheet({ open, childId, onClose }: Props) {
  const [message, setMessage] = useState('')
  const [restoreError, setRestoreError] = useState('')
  const [pendingPayload, setPendingPayload] = useState<BackupPayload | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [, setLastBackupAt] = useLocalStorage('starReward.lastBackupAt', '')

  const handleExport = async () => {
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      const payload = await exportBackup()
      downloadBackup(payload)
      setLastBackupAt(new Date().toISOString())
      const total = Object.values(payload.data).reduce((sum, rows) => sum + rows.length, 0)
      await writeOperationLog(childId, 'backup_export', 'Backup', null, null, { total })
      setMessage(`✅ 已导出备份文件（共 ${total} 条记录），请妥善保存到 iCloud 或其他位置。`)
    } finally {
      setBusy(false)
    }
  }

  const handleFile = async (file: File) => {
    setRestoreError('')
    setMessage('')
    try {
      const text = await file.text()
      const parsed: unknown = JSON.parse(text)
      const result = validateBackup(parsed)
      if (!result.ok) {
        setRestoreError(`备份校验未通过：${result.errors.join('；')}`)
        return
      }
      setPendingPayload(result.payload)
    } catch {
      setRestoreError('无法解析该文件，请选择有效的星愿 JSON 备份。')
    }
  }

  const confirmRestore = async () => {
    if (!pendingPayload || busy) return
    setBusy(true)
    setRestoreError('')
    try {
      // 恢复前自动导出一份当前数据备份（R7，防误操作）
      downloadBackup(await exportBackup())
      await restoreBackup(pendingPayload)
      await writeOperationLog(childId, 'backup_restore', 'Backup', null, null, {
        exportedAt: pendingPayload.exportedAt,
      })
      setPendingPayload(null)
      setMessage('✅ 数据恢复成功，页面数据已更新。')
    } catch (error) {
      setRestoreError(error instanceof Error ? error.message : '恢复失败，原数据未受影响')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} title="数据备份与恢复" onClose={onClose}>
      <p className="text-sm text-cocoa/60">
        IndexedDB 属于浏览器本地存储，清理网站数据、浏览器数据或设备丢失都可能造成数据丢失，
        请定期导出备份（PRD 13.4）。
      </p>

      <button
        type="button"
        onClick={() => void handleExport()}
        disabled={busy}
        className="mt-3 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow disabled:opacity-50"
      >
        💾 导出完整备份（JSON）
      </button>

      <div className="mt-4 border-t border-cocoa/10 pt-3">
        <p className="text-sm font-bold">从备份文件恢复</p>
        <p className="mt-1 text-xs text-cocoa/50">
          恢复为整体替换：现有数据将被备份文件内容覆盖；恢复前会自动导出一份当前数据备份。
        </p>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="mt-2 w-full rounded-2xl bg-white py-3 font-bold text-cocoa shadow-sm disabled:opacity-50"
        >
          📂 选择备份文件
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void handleFile(file)
            e.target.value = ''
          }}
        />
      </div>

      {message && <p className="mt-3 text-sm text-green-700">{message}</p>}
      {restoreError && <p className="mt-3 text-sm text-rose-600">{restoreError}</p>}

      {/* 恢复确认 */}
      <Sheet
        open={pendingPayload !== null}
        title="确认恢复数据"
        onClose={() => setPendingPayload(null)}
      >
        <p className="text-sm">
          备份导出时间：{pendingPayload?.exportedAt.slice(0, 19).replace('T', ' ')}
        </p>
        <p className="mt-2 text-sm text-rose-600">
          ⚠️ 恢复将用备份内容整体替换当前全部数据，此操作不可撤销（R7）。执行前会自动下载一份当前数据备份。
        </p>
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => setPendingPayload(null)}
            className="flex-1 rounded-2xl bg-white py-3 font-bold text-cocoa/60 shadow-sm"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => void confirmRestore()}
            disabled={busy}
            className="flex-1 rounded-2xl bg-sun py-3 font-bold text-cocoa shadow disabled:opacity-50"
          >
            确认恢复
          </button>
        </div>
      </Sheet>
    </Sheet>
  )
}
