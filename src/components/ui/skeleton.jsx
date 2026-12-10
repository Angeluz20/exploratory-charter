import { cn } from '../../lib/utils'

const LINE_WIDTHS = ['92%', '78%', '85%', '60%']

export function SkeletonField({ active, lines = 2, className, children }) {
  return (
    <div className={cn('relative', className)} aria-busy={active || undefined}>
      {children}
      {active && (
        <div
          className="absolute inset-0 rounded-lg border border-white/[0.13] bg-[#101012] px-3 py-[12px] flex flex-col gap-2 overflow-hidden"
          aria-hidden="true"
        >
          {Array.from({ length: lines }, (_, i) => (
            <div key={i} className="skeleton-line h-[10px] rounded" style={{ width: LINE_WIDTHS[i % LINE_WIDTHS.length] }} />
          ))}
        </div>
      )}
    </div>
  )
}
