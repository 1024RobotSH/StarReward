import { lazy, Suspense, useState } from 'react'
import { BottomNav } from './components/common/BottomNav'
import { useLocalStorage } from './hooks/useLocalStorage'
import { Calendar } from './pages/Calendar'
import { Gifts } from './pages/Gifts'
import { Home } from './pages/Home'
import { Onboarding } from './pages/Onboarding'
import { Settings } from './pages/Settings'
import type { ChildProfile, TabKey } from './types'

/** 成长页包含图表库（体积较大），按需加载 */
const Growth = lazy(() => import('./pages/Growth').then((m) => ({ default: m.Growth })))

const DEFAULT_PROFILE: ChildProfile = { name: '小星星', avatar: '🦁' }

function App() {
  const [onboardingDone, setOnboardingDone] = useLocalStorage('starReward.onboardingDone', false)
  const [profile, setProfile] = useLocalStorage('starReward.childProfile', DEFAULT_PROFILE)
  const [tab, setTab] = useState<TabKey>('home')
  const [settingsOpen, setSettingsOpen] = useState(false)

  if (settingsOpen) {
    return (
      <div className="mx-auto min-h-dvh w-full max-w-md bg-cream text-cocoa">
        <Settings
          profile={profile}
          onBack={() => setSettingsOpen(false)}
          onResetOnboarding={() => setOnboardingDone(false)}
        />
      </div>
    )
  }

  if (!onboardingDone) {
    return (
      <div className="mx-auto min-h-dvh w-full max-w-md bg-cream text-cocoa">
        <Onboarding
          onDone={(next) => {
            setProfile(next)
            setOnboardingDone(true)
          }}
        />
      </div>
    )
  }

  return (
    <div className="mx-auto min-h-dvh w-full max-w-md bg-cream text-cocoa">
      {tab === 'home' && <Home profile={profile} onOpenSettings={() => setSettingsOpen(true)} />}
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
