import * as React from 'react'
import { cn } from '../../lib/utils'

const Card = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      'rounded-xl border border-white/[0.13] bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.4),0_8px_24px_-12px_rgba(0,0,0,0.5)]',
      'transition-colors duration-200 hover:border-white/[0.22]',
      className
    )}
    {...props}
  />
))
Card.displayName = 'Card'

const CardHeader = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn('flex items-center gap-3 px-5 py-4 border-b border-white/[0.13] max-md:flex-wrap max-md:px-4', className)}
    {...props}
  />
))
CardHeader.displayName = 'CardHeader'

const CardHeaderIcon = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      'w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 text-primary',
      'bg-primary-action/12 border border-primary-action/25',
      className
    )}
    {...props}
  />
))
CardHeaderIcon.displayName = 'CardHeaderIcon'

const CardTitle = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn('font-display text-[15px] font-semibold text-on-surface', className)}
    {...props}
  />
))
CardTitle.displayName = 'CardTitle'

const CardContent = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('p-5', className)} {...props} />
))
CardContent.displayName = 'CardContent'

export { Card, CardHeader, CardHeaderIcon, CardTitle, CardContent }
