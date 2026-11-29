export default function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-background flex items-center justify-center p-4" style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}>
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-semibold tracking-tight text-white">Substrata</h1>
          <p className="text-sm text-white/40 mt-1">Personal substance tracker</p>
        </div>
        <div className="bg-surface border border-white/10 rounded-2xl p-6 sm:p-8">
          <h2 className="text-base font-medium text-white">{title}</h2>
          {subtitle && <p className="text-sm text-white/45 mt-1">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </main>
  )
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
      {children}
    </p>
  )
}

export function PrimaryButton({ children, disabled, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...rest}
      disabled={disabled}
      className="w-full bg-white text-black font-medium rounded-xl py-3 hover:bg-white/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
    >
      {children}
    </button>
  )
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong'
}
