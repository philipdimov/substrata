interface SkeletonProps {
  className?: string
}

export function Skeleton({ className = '' }: SkeletonProps) {
  return (
    <div
      className={`animate-pulse bg-white/5 rounded-lg ${className}`}
    />
  )
}

export function SkeletonText({ className = '' }: SkeletonProps) {
  return <div className={`animate-pulse bg-white/5 rounded h-4 ${className}`} />
}

export function ChartSkeleton() {
  return (
    <div className="w-full h-80 animate-pulse bg-white/[0.03] rounded-xl border border-white/[0.06] flex items-center justify-center">
      <div className="text-white/20 text-sm">Loading chart…</div>
    </div>
  )
}

export function StatsSkeleton() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map((i) => (
        <div key={i} className="bg-white/[0.03] border border-white/[0.06] rounded-xl p-4 animate-pulse">
          <div className="h-3 bg-white/10 rounded w-24 mb-3" />
          <div className="grid grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((j) => (
              <div key={j}>
                <div className="h-2 bg-white/5 rounded w-16 mb-1" />
                <div className="h-4 bg-white/10 rounded w-20" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
