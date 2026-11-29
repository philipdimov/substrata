'use client'

import { useStore } from '@/lib/store'
import Navbar from '@/components/layout/Navbar'
import SaveBanner from '@/components/layout/SaveBanner'
import SetupScreen from './SetupScreen'
import UnlockScreen from './UnlockScreen'
import { NeedsNewPasswordScreen, NeedsTokenScreen } from './RecoveryScreens'

/** Shows setup / unlock screens until data is decrypted, then the app. */
export default function Gate({ children }: { children: React.ReactNode }) {
  const { phase } = useStore()

  switch (phase.kind) {
    case 'loading':
      return <div className="min-h-screen" />
    case 'setup':
      return <SetupScreen />
    case 'locked':
      return <UnlockScreen />
    case 'needs-token':
      return <NeedsTokenScreen reason={phase.reason} />
    case 'needs-new-password':
      return <NeedsNewPasswordScreen />
    case 'ready':
      return (
        <div className="min-h-screen bg-background">
          <Navbar />
          <SaveBanner />
          <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-28 sm:pb-8">{children}</main>
        </div>
      )
  }
}
