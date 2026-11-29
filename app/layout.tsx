import type { Metadata, Viewport } from 'next'
import './globals.css'
import { StoreProvider } from '@/lib/store'
import Gate from '@/components/auth/Gate'
import { asset } from '@/lib/paths'

export const metadata: Metadata = {
  title: 'Substrata',
  description: 'Personal substance consumption tracker',
  manifest: asset('/manifest.webmanifest'),
  icons: {
    icon: [{ url: asset('/icon-192.png'), sizes: '192x192', type: 'image/png' }],
    apple: [{ url: asset('/apple-touch-icon.png'), sizes: '180x180' }],
  },
  appleWebApp: { capable: true, title: 'Substrata', statusBarStyle: 'black-translucent' },
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0f0f11',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans bg-background text-white min-h-screen">
        <StoreProvider>
          <Gate>{children}</Gate>
        </StoreProvider>
      </body>
    </html>
  )
}
