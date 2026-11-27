import { useEffect, useState } from 'react'
import { BottomNav } from './components/common/BottomNav'
import { PinGateSheet } from './components/parent/PinGateSheet'
import { useLocalStorage } from './hooks/useLocalStorage'
import { Gifts } from './pages/Gifts'
import { Home } from './pages/Home'
import { Journal } from './pages/Journal'
import { Onboarding } from './pages/Onboarding'
import { Settings } from './pages/Settings'
import { migrateGiftTargetFromLocalStorage } from './services/giftService'
import { hasPin, isParentUnlocked } from './services/pinService'
import { syncDailyStar } from './services/starService'
import { ensureTasksThrough, getOrCreateChildProfile, seedOnboarding } from './services/taskService'
import type { ChildProfile, TabKey } from './types'
import { todayKey } from './utils/dateKey'

const DEFAULT_PROFILE: ChildProfile = { name: '小星星', avatar: '🦁' }

function App() {
  const [onboardingDone, setOnboardingDone] = useLocalStorage('starReward.onboardingDone', false)
  const [profile, setProfile] = useLocalStorage('starReward.childProfile', DEFAULT_PROFILE)
  const [tab, setTab] = useState<TabKey>('home')
  const [pinGateOpen, setPinGateOpen] = useState(false)

  // 打开 App 时：确保孩子档案存在 → 补生成任务至今天（R3）→
  // 同步今日获星流水 → 迁移引导期礼物目标
  useEffect(() => {
    if (!onboardingDone) return
    void (async () => {
      const child = await getOrCreateChildProfile(profile.name, profile.avatar)
      await ensureTasksThrough(child.id!, todayKey())
      await syncDailyStar(child.id!, todayKey())
      await migrateGiftTargetFromLocalStorage(child.id!)
    })()
  }, [onboardingDone, profile])

  /** 进入「我的」需要家长 PIN（已设置 PIN 且会话未解锁时） */
  const handleTabChange = (next: TabKey) => {
    if (next === 'mine' && hasPin() && !isParentUnlocked()) {
      setPinGateOpen(true)
      return
    }
    setTab(next)
  }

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

  if (!onboardingDone) {
    return (
      <div className="mx-auto min-h-dvh w-full max-w-md bg-cream text-cocoa">
        <Onboarding onDone={handleOnboardingDone} />
      </div>
    )
  }

  return (
    <div className="mx-auto min-h-dvh w-full max-w-md bg-cream text-cocoa">
      {tab === 'home' && <Home onGoMine={() => handleTabChange('mine')} />}
      {tab === 'journal' && <Journal />}
      {tab === 'gifts' && <Gifts />}
      {tab === 'mine' && <Settings />}
      <BottomNav active={tab} onChange={handleTabChange} />
      <PinGateSheet
        open={pinGateOpen}
        title="进入我的"
        onSuccess={() => {
          setPinGateOpen(false)
          setTab('mine')
        }}
        onClose={() => setPinGateOpen(false)}
      />
    </div>
  )
}

export default App
