import { lazy, Suspense, useEffect, useState } from 'react'
import { BottomNav } from './components/common/BottomNav'
import { useLocalStorage } from './hooks/useLocalStorage'
import { Calendar } from './pages/Calendar'
import { Gifts } from './pages/Gifts'
import { Home } from './pages/Home'
import { Onboarding } from './pages/Onboarding'
import { Settings } from './pages/Settings'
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

  // 打开 App 时确保孩子档案存在，并补生成任务至今天（R3）
  useEffect(() => {
    if (!onboardingDone || settingsOpen) return
    void (async () => {
      const child = await getOrCreateChildProfile(profile.name, profile.avatar)
      await ensureTasksThrough(child.id!, todayKey())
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
      {tab === 'home' && <Home onOpenSettings={() => setSettingsOpen(true)} />}
      {tab === 'calendar' && <Calendar />}
      {tab === 'growth' && (
        <Suspense fallback={<div className="px-5 pt-8 text-cocoa/60">加载中…</div>}>
          <Growth />
        </Suspense>
      )}
      {tab === 'gifts' && <Gifts />}
      <BottomNav active={tab} onChange={setTab} />
    </div>
  )
}

export default App
