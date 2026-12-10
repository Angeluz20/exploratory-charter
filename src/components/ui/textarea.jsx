import * as React from 'react'
import { cn } from '../../lib/utils'

const Textarea = React.forwardRef(({ className, ...props }, ref) => (
  <textarea
    className={cn(
      'w-full rounded-lg border border-white/[0.13] bg-surface-low px-3 py-[10px]',
      'text-sm text-on-surface font-sans placeholder:text-on-s3',
      'outline-none resize-vertical min-h-[80px]',
      'transition-[border-color,box-shadow] duration-200',
      'focus:border-white/40',
      'disabled:opacity-40 disabled:cursor-not-allowed',
      className
    )}
    ref={ref}
    {...props}
  />
))
Textarea.displayName = 'Textarea'

export { Textarea }
