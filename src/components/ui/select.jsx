import * as React from 'react'
import { cn } from '../../lib/utils'

const ARROW_SVG = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%238f8f9c' stroke-width='1.5' stroke-linecap='round'%3E%3Cpath d='M4 6l4 4 4-4'/%3E%3C/svg%3E\")"

const Select = React.forwardRef(({ className, children, style, ...props }, ref) => (
  <select
    className={cn(
      'w-full rounded-lg border border-white/[0.15] px-3 py-[10px]',
      'text-sm text-on-surface font-sans',
      'outline-none appearance-none cursor-pointer',
      'transition-[border-color,box-shadow] duration-200',
      'focus:border-white/40',
      'bg-no-repeat pr-8',
      className
    )}
    style={{
      backgroundColor: '#101012',
      backgroundImage: ARROW_SVG,
      backgroundPosition: 'right 12px center',
      backgroundSize: '16px 16px',
      ...style,
    }}
    ref={ref}
    {...props}
  >
    {children}
  </select>
))
Select.displayName = 'Select'

export { Select }
