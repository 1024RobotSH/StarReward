import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { BottomNav } from './components/common/BottomNav'
import { PinGateSheet } from './components/parent/PinGateSheet'
import { ChildProfileContext } from './contexts/ChildProfileContext'
import { db } from './database/db'
import { useLocalStorage } from './hooks/useLocalStorage'
import { usePinGate } from './hooks/usePinGate'
import { Gifts } from './pages/Gifts'
import { Home } from './pages/Home'
import { Journal } from './pages/Journal'
import { Onboarding } from './pages/Onboarding'
import { Settings } from './pages/Settings'
import { migrateGiftTargetFromLocalStorage } from './services/giftService'
import { syncDailyStar } from './services/starService'
import { ensureTasksThrough, getOrCreateChildProfile, seedOnboarding } from './services/taskService'
import type { ChildProfile, TabKey } from './types'
import { todayKey } from './utils/dateKey'

const DEFAULT_PROFILE: ChildProfile = { name: '小星星', avatar: '🐯' }

function App() {
  const [onboardingDone, setOnboardingDone] = useLocalStorage('starReward.onboardingDone', false)
  const [profile, setProfile] = useLocalStorage('starReward.childProfile', DEFAULT_PROFILE)
  const [tab, setTab] = useState<TabKey>('home')
  const { gateOpen, closeGate, requireParent, runPendingOp } = usePinGate()

  /** 全局孩子档案（所有页面共享同一个 liveQuery 结果） */
  const child = useLiveQuery(() => db.childProfiles.toCollection().first(), [])

  // 打开 App 时：确保孩子档案存在 → 补生成任务至今天（R3）→
  // 同步今日获星流水 → 迁移引导期礼物目标
  useEffect(() => {
    if (!onboardingDone) return
    void (async () => {
      const created = await getOrCreateChildProfile(profile.name, profile.avatar)
      await ensureTasksThrough(created.id!, todayKey())
      await syncDailyStar(created.id!, todayKey())
      await migrateGiftTargetFromLocalStorage(created.id!)
    })()
  }, [onboardingDone, profile])

  /** 进入「我的」需要家长 PIN（R25） */
  const handleTabChange = (next: TabKey) => {
    if (next === 'mine') {
      requireParent(() => setTab('mine'))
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
    <ChildProfileContext.Provider value={child}>
      <div className="mx-auto min-h-dvh w-full max-w-md bg-cream text-cocoa">
        {tab === 'home' && <Home />}
        {tab === 'journal' && <Journal />}
        {tab === 'gifts' && <Gifts />}
        {tab === 'mine' && <Settings />}
        <BottomNav active={tab} onChange={handleTabChange} />
        <PinGateSheet
          open={gateOpen}
          title="进入我的"
          onSuccess={runPendingOp}
          onClose={closeGate}
        />
      </div>
    </ChildProfileContext.Provider>
  )
}

export default App
