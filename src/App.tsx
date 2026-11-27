import { lazy, Suspense, useEffect, useState } from 'react'
import { BottomNav } from './components/common/BottomNav'
import { PinGateSheet } from './components/parent/PinGateSheet'
import { useLocalStorage } from './hooks/useLocalStorage'
import { Calendar } from './pages/Calendar'
import { Gifts } from './pages/Gifts'
import { Home } from './pages/Home'
import { Onboarding } from './pages/Onboarding'
import { Settings } from './pages/Settings'
import { migrateGiftTargetFromLocalStorage } from './services/giftService'
import { hasPin, isParentUnlocked } from './services/pinService'
import { syncDailyStar } from './services/starService'
import { ensureTasksThrough, getOrCreateChildProfile, seedOnboarding } from './services/taskService'
import type { ChildProfile, TabKey } from './types'
import { todayKey } from './utils/dateKey'

/** 成长页包含图表库（体积较大），按需加载 */
const Growth = lazy(() => import('./pages/Growth').then((m) => ({ default: m.Growth })))

const DEFAULT_PROFILE: ChildProfile = { name: '小星星', avatar: '🦁' }

function App() {
  const [onboardingDone, setOnboardingDone] = useLocalStorage('starReward.onboardingDone', false)
  const [profile, setProfile] = useLocalStorage('starReward.childProfile', DEFAULT_PROFILE)
  const [tab, setTab] = useState<TabKey>('home')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [pinGateOpen, setPinGateOpen] = useState(false)

  // 进入家长设置需要 PIN 保护（PRD 14.2 / R6：会话 10 分钟内免重复输入）
  const handleOpenSettings = () => {
    if (hasPin() && !isParentUnlocked()) {
      setPinGateOpen(true)
      return
    }
    setSettingsOpen(true)
  }

  // 打开 App 时：确保孩子档案存在 → 补生成任务至今天（R3）→
  // 同步今日获星流水（治愈未完成的同步）→ 迁移引导期礼物目标
  useEffect(() => {
    if (!onboardingDone || settingsOpen) return
    void (async () => {
      const child = await getOrCreateChildProfile(profile.name, profile.avatar)
      await ensureTasksThrough(child.id!, todayKey())
      await syncDailyStar(child.id!, todayKey())
      await migrateGiftTargetFromLocalStorage(child.id!)
    })()
  }, [onboardingDone, settingsOpen, profile])

  const handleOnboardingDone = (
    next: ChildProfile,
    templates: { emoji: string; name: string }[],
  ) => {
    void (async () => {
      await seedOnboarding(next, templates)
      setProfile(next)
      setOnboardingDone(true)
    })()
  }

  if (settingsOpen) {
    return (
      <div className="mx-auto min-h-dvh w-full max-w-md bg-cream text-cocoa">
        <Settings
          onBack={() => setSettingsOpen(false)}
          onResetOnboarding={() => setOnboardingDone(false)}
        />
      </div>
    )
  }

  if (!onboardingDone) {
    return (
      <div className="mx-auto min-h-dvh w-full max-w-md bg-cream text-cocoa">
        <Onboarding onDone={handleOnboardingDone} />
      </div>
    )
  }

  return (
    <div className="mx-auto min-h-dvh w-full max-w-md bg-cream text-cocoa">
      {tab === 'home' && <Home onOpenSettings={handleOpenSettings} />}
      {tab === 'calendar' && <Calendar />}
      {tab === 'growth' && (
        <Suspense fallback={<div className="px-5 pt-8 text-cocoa/60">加载中…</div>}>
          <Growth />
        </Suspense>
      )}
      {tab === 'gifts' && <Gifts />}
      <BottomNav active={tab} onChange={setTab} />
      <PinGateSheet
        open={pinGateOpen}
        title="进入家长设置"
        onSuccess={() => {
          setPinGateOpen(false)
          setSettingsOpen(true)
        }}
        onClose={() => setPinGateOpen(false)}
      />
    </div>
  )
}

export default App
