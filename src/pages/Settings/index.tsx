import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { ChildAvatar } from '../../components/avatar/ChildAvatar'
import { BackupSheet } from '../../components/backup/BackupSheet'
import { CsvExportSheet } from '../../components/backup/CsvExportSheet'
import { Card } from '../../components/common/Card'
import { GiftSettingSheet } from '../../components/gift/GiftSettingSheet'
import { Sheet } from '../../components/common/Sheet'
import { PinSettingsSheet } from '../../components/parent/PinSettingsSheet'
import { db } from '../../database/db'
import { useLocalStorage } from '../../hooks/useLocalStorage'
import { hasPin, isPinEnabled } from '../../services/pinService'
import { getStarBalance } from '../../services/starService'
import { updateChildProfile } from '../../services/taskService'
import { APP_VERSION, CHILD_AVATARS, ZODIAC_NAMES } from '../../utils/constants'
import { OperationLogsView } from './OperationLogsView'
import { TemplateManager } from './TemplateManager'

/**
 * 「我的」页（UI 设计稿 05）：孩子信息、家长设置分区、功能菜单、
 * 备份状态卡（R9 备份提醒移入此处）与应用版本信息。
 */

type MenuItem = {
  emoji: string
  label: string
  bg: string
  lock: boolean
  action: 'templates' | 'gift' | 'logs' | 'pin' | 'backup' | 'csv'
}

const MENU_ITEMS: MenuItem[] = [
  { emoji: '📋', label: '任务管理', bg: 'bg-softblue', lock: false, action: 'templates' },
  { emoji: '🎁', label: '目标礼物', bg: 'bg-softpink', lock: true, action: 'gift' },
  { emoji: '📜', label: '操作日志', bg: 'bg-sun-soft', lock: false, action: 'logs' },
  { emoji: '🔐', label: '家长 PIN', bg: 'bg-lav-soft', lock: true, action: 'pin' },
  { emoji: '💾', label: '数据备份与恢复', bg: 'bg-softgreen', lock: true, action: 'backup' },
  { emoji: '📄', label: 'CSV 数据导出', bg: 'bg-[#F3ECDD]', lock: false, action: 'csv' },
]

export function Settings() {
  const [view, setView] = useState<'menu' | 'templates' | 'logs'>('menu')
  const [profileSheetOpen, setProfileSheetOpen] = useState(false)
  const [profileName, setProfileName] = useState('')
  const [profileAvatar, setProfileAvatar] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [pinSheetOpen, setPinSheetOpen] = useState(false)
  const [backupSheetOpen, setBackupSheetOpen] = useState(false)
  const [csvSheetOpen, setCsvSheetOpen] = useState(false)
  const [giftSheetOpen, setGiftSheetOpen] = useState(false)
  const [pinActive, setPinActive] = useState(() => isPinEnabled() && hasPin())

  const child = useLiveQuery(() => db.childProfiles.toCollection().first(), [])
  const balance = useLiveQuery(() => (child ? getStarBalance(child.id!) : undefined), [child?.id])

  // 备份状态（R9）：距上次备份超过 7 天时提示，可延后 7 天
  const [lastBackupAt, setLastBackupAt] = useLocalStorage('starReward.lastBackupAt', '')
  const backupDays = useMemo(() => {
    if (!lastBackupAt) return null
    const elapsed = Date.now() - Date.parse(lastBackupAt)
    if (!Number.isFinite(elapsed) || elapsed < 0) return null
    return Math.floor(elapsed / 86_400_000)
  }, [lastBackupAt])
  const backupOverdue = backupDays === null || backupDays >= 7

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
    if (item.action === 'templates') setView('templates')
    if (item.action === 'logs') setView('logs')
    if (item.action === 'gift') setGiftSheetOpen(true)
    if (item.action === 'pin') setPinSheetOpen(true)
    if (item.action === 'backup') setBackupSheetOpen(true)
    if (item.action === 'csv') setCsvSheetOpen(true)
  }

  return (
    <div className="px-5 pt-8 pb-32">
      <header className="mb-4">
        <h1 className="text-2xl font-bold">我的</h1>
        <p className="mt-0.5 text-xs text-muted">孩子档案与家长设置</p>
      </header>

      {/* 孩子信息（点击整卡编辑昵称和头像）：头像 + 姓名/生肖 + 星星余额 */}
      <Card>
        <button type="button" onClick={openProfileSheet} className="flex w-full items-center gap-3 text-left">
          <ChildAvatar emoji={child?.avatar ?? '🐯'} className="h-14 w-14" />
          <span className="min-w-0 flex-1">
            <b className="block truncate text-lg leading-tight">{child?.name ?? '—'}</b>
            {ZODIAC_NAMES[child?.avatar ?? ''] && (
              <span className="mt-0.5 block text-[11px] text-muted">
                生肖 · {ZODIAC_NAMES[child?.avatar ?? '']}
              </span>
            )}
          </span>
          <span className="shrink-0 rounded-xl bg-sun-soft px-2.5 py-1.5 text-center">
            <span className="block text-[9px] font-bold leading-none text-[#8A6412]">星星余额</span>
            <b className="mt-0.5 block text-sm leading-tight text-[#5B3E12]">⭐ {balance ?? '…'} 颗</b>
          </span>
          <span className="shrink-0 text-muted">›</span>
        </button>
      </Card>

      {/* 家长设置分区卡 */}
      <div className="mt-3 flex items-center gap-3 rounded-[20px] border border-[#DDD6FA] bg-gradient-to-r from-lav-soft to-softblue p-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-white text-xl">
          🔒
        </span>
        <div className="flex-1">
          <b className="block text-[15px] leading-tight">家长设置</b>
          <p className="text-[11px] text-[#726992]">
            任务 · 奖励 · 礼物 · 数据管理{!pinActive && '（保护未开启）'}
          </p>
        </div>
        {pinActive && (
          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-[#6C5EA8]">
            需 PIN
          </span>
        )}
      </div>

      {/* 功能菜单 */}
      <Card className="mt-3 space-y-1.5 p-2">
        {MENU_ITEMS.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => handleMenuClick(item)}
            className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left active:opacity-80 ${item.bg}`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-base">
              {item.emoji}
            </span>
            <b className="flex-1 text-sm">{item.label}</b>
            {item.lock && pinActive && (
              <span className="rounded-md bg-lav-soft px-1.5 py-0.5 text-[10px] font-bold text-[#9C8AB0]">
                需 PIN
              </span>
            )}
            <span className="text-[#C9B9A4]">›</span>
          </button>
        ))}
      </Card>

      {/* 备份状态卡（R9：每 7 天提醒） */}
      <Card className={`mt-3 flex items-center gap-2.5 ${backupOverdue ? 'border-[#FFE0D7] bg-[#FFF8F5]' : ''}`}>
        <span className="text-2xl">☁️</span>
        <div className="min-w-0 flex-1">
          <b className="block text-[13px]">
            备份状态：{backupDays === null ? '尚未备份' : `已 ${backupDays} 天未备份`}
          </b>
          <p className="text-[10px] text-muted">数据仅存于本机浏览器</p>
          {backupOverdue && (
            <button
              type="button"
              onClick={() => setLastBackupAt(new Date().toISOString())}
              className="mt-1 text-[10px] text-[#B5563B] underline underline-offset-2"
            >
              7 天后再提醒
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setBackupSheetOpen(true)}
          className="shrink-0 rounded-full bg-sun px-3.5 py-2 text-xs font-extrabold text-[#5B3E12] shadow-sm"
        >
          去备份
        </button>
      </Card>

      {/* 应用信息 */}
      <Card className="mt-3">
        <b className="block text-[13px]">关于星愿</b>
        <p className="mt-1 text-[11px] leading-[1.75] text-muted">
          星愿 v{APP_VERSION} · 记录成长，收集星星
          <br />
          数据存储：本地 IndexedDB，不上传云端
          <br />
          安装：iPhone Safari → 分享 → 添加到主屏幕
        </p>
      </Card>

      {/* 孩子信息编辑 */}
      <Sheet open={profileSheetOpen} title="孩子信息" onClose={() => setProfileSheetOpen(false)}>
        <label className="mb-1 block text-sm font-semibold">昵称</label>
        <input
          type="text"
          value={profileName}
          onChange={(e) => setProfileName(e.target.value)}
          className="w-full rounded-2xl border border-line bg-white px-4 py-3 text-cocoa shadow-sm outline-none"
        />
        <p className="mt-3 mb-1 text-sm font-semibold">生肖头像</p>
        <div className="grid grid-cols-4 gap-2">
          {CHILD_AVATARS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => setProfileAvatar(emoji)}
              className={`flex flex-col items-center gap-0.5 rounded-2xl border py-2 shadow-sm ${
                profileAvatar === emoji ? 'border-sun bg-sun-soft' : 'border-line bg-white'
              }`}
            >
              <ChildAvatar emoji={emoji} className="h-11 w-11" />
              <span className="text-[10px] font-semibold text-muted">{ZODIAC_NAMES[emoji]}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void saveProfile()}
          disabled={savingProfile}
          className="mt-4 w-full rounded-full bg-sun py-3 font-bold text-[#5B3E12] shadow-[0_3px_0_#E3A52E] disabled:opacity-60"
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
        onClose={() => {
          setPinSheetOpen(false)
          setPinActive(isPinEnabled() && hasPin())
        }}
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
