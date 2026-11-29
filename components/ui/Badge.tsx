interface BadgeProps {
  color?: string
  children: React.ReactNode
  className?: string
  active?: boolean
  onClick?: () => void
}

export default function Badge({ color, children, className = '', active = true, onClick }: BadgeProps) {
  const isClickable = typeof onClick === 'function'

  return (
    <span
      onClick={onClick}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onKeyDown={isClickable ? (e) => { if (e.key === 'Enter' || e.key === ' ') onClick() } : undefined}
      className={`
        inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium
        border transition-all duration-200
        ${isClickable ? 'cursor-pointer select-none' : ''}
        ${active
          ? 'bg-white/10 border-white/20 text-white'
          : 'bg-transparent border-white/10 text-white/30'
        }
        ${className}
      `}
      style={active && color ? { borderColor: `${color}40`, backgroundColor: `${color}18`, color } : undefined}
    >
      {color && (
        <span
          className="w-1.5 h-1.5 rounded-full flex-shrink-0"
          style={{ backgroundColor: active ? color : 'rgba(255,255,255,0.2)' }}
        />
      )}
      {children}
    </span>
  )
}
