import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { BackupSheet } from '../../components/backup/BackupSheet'
import { CsvExportSheet } from '../../components/backup/CsvExportSheet'
import { Card } from '../../components/common/Card'
import { GiftSettingSheet } from '../../components/gift/GiftSettingSheet'
import { Sheet } from '../../components/common/Sheet'
import { PinSettingsSheet } from '../../components/parent/PinSettingsSheet'
import { db } from '../../database/db'
import { updateChildProfile } from '../../services/taskService'
import { APP_VERSION, CHILD_AVATARS } from '../../utils/constants'
import { OperationLogsView } from './OperationLogsView'
import { TemplateManager } from './TemplateManager'

/**
 * 「我的」页：孩子信息、任务管理、礼物目标、操作日志、家长 PIN、
 * 备份恢复、CSV 导出与应用版本信息。
 */

type MenuItem = {
  emoji: string
  label: string
  description: string
  action?: 'templates' | 'gift' | 'logs' | 'pin' | 'backup' | 'csv'
}

const MENU_ITEMS: MenuItem[] = [
  { emoji: '📋', label: '任务管理', description: '创建和管理任务：名称、图标、分类、出现星期与奖励（1-3 分钟）。', action: 'templates' },
  { emoji: '🎁', label: '礼物目标设置', description: '设置礼物名称、图标与目标星星数；新目标自动停用旧目标。', action: 'gift' },
  { emoji: '📜', label: '操作日志', description: '查看任务、补录、状态、星星调整等操作记录及修改前后数据。', action: 'logs' },
  { emoji: '🔒', label: '家长 PIN', description: '设置、修改或关闭家长 PIN，加盐哈希保存，不写入备份。', action: 'pin' },
  { emoji: '💾', label: '数据备份与恢复', description: 'JSON 完整备份与整体替换恢复，校验通过后执行，恢复前自动备份。', action: 'backup' },
  { emoji: '📄', label: 'CSV 数据导出', description: '一键导出全部数据（任务、奖励、星星流水、兑换历史）。', action: 'csv' },
]

export function Settings() {
  const [view, setView] = useState<'menu' | 'templates' | 'logs'>('menu')
  const [activeItem, setActiveItem] = useState<MenuItem | null>(null)
  const [profileSheetOpen, setProfileSheetOpen] = useState(false)
  const [profileName, setProfileName] = useState('')
  const [profileAvatar, setProfileAvatar] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [pinSheetOpen, setPinSheetOpen] = useState(false)
  const [backupSheetOpen, setBackupSheetOpen] = useState(false)
  const [csvSheetOpen, setCsvSheetOpen] = useState(false)
  const [giftSheetOpen, setGiftSheetOpen] = useState(false)

  const child = useLiveQuery(() => db.childProfiles.toCollection().first(), [])

  const openProfileSheet = () => {
    setProfileName(child?.name ?? '')
    setProfileAvatar(child?.avatar ?? '🦁')
    setProfileSheetOpen(true)
  }

  const saveProfile = async () => {
    if (!child) return
    const name = profileName.trim()
    if (!name || savingProfile) return
    setSavingProfile(true)
    try {
      await updateChildProfile(child.id!, { name, avatar: profileAvatar })
      setProfileSheetOpen(false)
    } finally {
      setSavingProfile(false)
    }
  }

  if (view === 'templates') {
    return <TemplateManager onBack={() => setView('menu')} />
  }

  if (view === 'logs') {
    return <OperationLogsView onBack={() => setView('menu')} />
  }

  const handleMenuClick = (item: MenuItem) => {
    if (item.action === 'templates') {
      setView('templates')
      return
    }
    if (item.action === 'logs') {
      setView('logs')
      return
    }
    if (item.action === 'gift') {
      setGiftSheetOpen(true)
      return
    }
    if (item.action === 'pin') {
      setPinSheetOpen(true)
      return
    }
    if (item.action === 'backup') {
      setBackupSheetOpen(true)
      return
    }
    if (item.action === 'csv') {
      setCsvSheetOpen(true)
      return
    }
    setActiveItem(item)
  }

  return (
    <div className="px-5 pt-8 pb-32">
      <header className="mb-4">
        <h1 className="text-xl font-bold">我的</h1>
      </header>

      {/* 孩子信息 */}
      <Card>
        <button type="button" onClick={openProfileSheet} className="flex w-full items-center gap-4 text-left">
          <span className="text-4xl">{child?.avatar ?? '🦁'}</span>
          <span className="flex-1">
            <span className="block font-bold">{child?.name ?? '—'}</span>
            <span className="block text-xs text-cocoa/60">点击编辑昵称和头像</span>
          </span>
          <span className="text-cocoa/40">›</span>
        </button>
      </Card>

      {/* 功能入口 */}
      <Card className="mt-4 p-0">
        {MENU_ITEMS.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => handleMenuClick(item)}
            className="flex w-full items-center gap-3 border-t border-cocoa/10 px-4 py-3 text-left first:border-t-0"
          >
            <span className="text-xl">{item.emoji}</span>
            <span className="flex-1 text-sm font-semibold">{item.label}</span>
            <span className="text-cocoa/40">›</span>
          </button>
        ))}
      </Card>

      {/* 应用信息 */}
      <Card className="mt-4">
        <p className="text-sm font-bold">关于星愿</p>
        <p className="mt-1 text-xs text-cocoa/60">
          星愿 v{APP_VERSION}
          <br />
          数据存储：本地 IndexedDB（Dexie），无云端依赖
          <br />
          部署：GitHub Actions → GitHub Pages
          <br />
          安装：iPhone Safari 分享 → 添加到主屏幕
        </p>
      </Card>

      {/* 功能说明面板 */}
      <Sheet open={activeItem !== null} title={activeItem?.label ?? ''} onClose={() => setActiveItem(null)}>
        <p className="text-sm">{activeItem?.description}</p>
      </Sheet>

      {/* 孩子信息编辑 */}
      <Sheet open={profileSheetOpen} title="孩子信息" onClose={() => setProfileSheetOpen(false)}>
        <label className="mb-1 block text-sm font-semibold">昵称</label>
        <input
          type="text"
          value={profileName}
          onChange={(e) => setProfileName(e.target.value)}
          className="w-full rounded-2xl bg-white px-4 py-3 text-cocoa shadow-sm outline-none"
        />
        <p className="mt-3 mb-1 text-sm font-semibold">头像</p>
        <div className="grid grid-cols-4 gap-2">
          {CHILD_AVATARS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => setProfileAvatar(emoji)}
              className={`rounded-2xl py-3 text-3xl shadow-sm ${
                profileAvatar === emoji ? 'bg-sun/70' : 'bg-white'
              }`}
            >
              {emoji}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void saveProfile()}
          disabled={savingProfile}
          className="mt-4 w-full rounded-2xl bg-sun py-3 font-bold text-cocoa shadow disabled:opacity-60"
        >
          保存
        </button>
      </Sheet>

      {/* 礼物目标设置 */}
      <GiftSettingSheet
        open={giftSheetOpen}
        childId={child?.id}
        onClose={() => setGiftSheetOpen(false)}
      />

      {/* 家长 PIN 设置 */}
      <PinSettingsSheet
        open={pinSheetOpen}
        childId={child?.id}
        onClose={() => setPinSheetOpen(false)}
      />

      {/* 数据备份与恢复 */}
      <BackupSheet
        open={backupSheetOpen}
        childId={child?.id}
        onClose={() => setBackupSheetOpen(false)}
      />

      {/* CSV 导出 */}
      <CsvExportSheet open={csvSheetOpen} onClose={() => setCsvSheetOpen(false)} />
    </div>
  )
}
