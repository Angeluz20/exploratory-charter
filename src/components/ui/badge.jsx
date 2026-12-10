import * as React from 'react'
import { cva } from 'class-variance-authority'
import { cn } from '../../lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border cursor-pointer transition-all whitespace-nowrap select-none',
  {
    variants: {
      variant: {
        default: 'border-white/[0.13] text-on-s2 hover:border-white/25 hover:text-on-surface',
        selected: 'bg-primary-action/15 border-primary-action/50 text-primary',
        high: 'border-sev-high/40 text-sev-high',
        med: 'border-sev-med/40 text-sev-med',
        low: 'border-sev-low/40 text-sev-low',
        obs: 'border-sev-obs/40 text-sev-obs',
      },
    },
    defaultVariants: { variant: 'default' },
  }
)

const Badge = React.forwardRef(({ className, variant, ...props }, ref) => (
  <span ref={ref} className={cn(badgeVariants({ variant }), className)} {...props} />
))
Badge.displayName = 'Badge'

export { Badge, badgeVariants }
