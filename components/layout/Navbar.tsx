'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useStore } from '@/lib/store'
import SaveIndicator from './SaveIndicator'

const navLinks = [
  { href: '/', label: 'Dashboard', mobileLabel: 'Home' },
  { href: '/calendar', label: 'Calendar', mobileLabel: 'Calendar' },
  { href: '/log', label: 'Log entry', mobileLabel: 'Log' },
  { href: '/import', label: 'Import', mobileLabel: 'Import' },
  { href: '/substances', label: 'Substances', mobileLabel: 'Subs' },
  { href: '/settings', label: 'Settings', mobileLabel: 'Settings' },
]

function NavIcon({ href }: { href: string }) {
  const cls = 'w-[22px] h-[22px]'
  const props = { className: cls, fill: 'none', viewBox: '0 0 24 24', stroke: 'currentColor', strokeWidth: 1.75 } as const

  if (href === '/')
    return (
      <svg {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
      </svg>
    )

  if (href === '/calendar')
    return (
      <svg {...props}>
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    )

  if (href === '/log')
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="9" />
        <line x1="12" y1="8" x2="12" y2="16" />
        <line x1="8" y1="12" x2="16" y2="12" />
      </svg>
    )

  if (href === '/import')
    return (
      <svg {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
      </svg>
    )

  if (href === '/substances')
    return (
      <svg {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
      </svg>
    )

  // settings
  return (
    <svg {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  )
}

export default function Navbar() {
  // usePathname() excludes the basePath; normalise the trailing slash from trailingSlash: true.
  const raw = usePathname()
  const pathname = raw.length > 1 ? raw.replace(/\/$/, '') : raw
  const { lock } = useStore()

  return (
    <>
      {/* Top bar */}
      <nav className="border-b border-white/[0.07] bg-background/80 backdrop-blur-sm sticky top-0 z-40" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14">
            <div className="flex items-center gap-6">
              <Link href="/" className="text-white font-semibold tracking-tight text-base">
                Substrata
              </Link>
              {/* Desktop links */}
              <div className="hidden sm:flex items-center gap-1">
                {navLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`px-3 py-1.5 rounded-md text-sm transition-colors ${
                      pathname === link.href
                        ? 'text-white bg-white/10'
                        : 'text-white/50 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <SaveIndicator />
              <button
                onClick={lock}
                className="text-sm text-white/50 hover:text-white transition-colors px-3 py-1.5 rounded-md border border-white/10 hover:border-white/20"
              >
                Lock
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile bottom navigation */}
      <nav
        className="sm:hidden fixed bottom-0 left-0 right-0 z-50 bg-background/95 backdrop-blur-md border-t border-white/[0.07]"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 4px)' }}
      >
        <div className="flex">
          {navLinks.map((link) => {
            const active = pathname === link.href
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex-1 flex flex-col items-center justify-center gap-1 pt-2 pb-1.5 transition-colors ${
                  active ? 'text-white' : 'text-white/35'
                }`}
              >
                <NavIcon href={link.href} />
                <span className="text-[9px] font-medium leading-none">{link.mobileLabel}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
