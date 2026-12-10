import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva } from 'class-variance-authority'
import { cn } from '../../lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium font-sans transition-[transform,background-color,border-color,color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none',
  {
    variants: {
      variant: {
        default: 'border border-transparent bg-on-surface text-bg hover:bg-white',
        outline: 'border border-white/[0.10] bg-surface-high text-on-surface hover:bg-surface-bright',
        ghost: 'border border-transparent bg-transparent text-on-s2 hover:bg-white/[0.07] hover:text-on-surface',
        destructive: 'border border-transparent bg-sev-high/10 text-sev-high hover:bg-sev-high/20',
        action: 'border border-transparent bg-on-surface text-bg hover:bg-white',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-7 px-3 text-xs',
        lg: 'h-11 px-6 text-base',
        icon: 'h-8 w-8 p-0',
        xs: 'h-6 px-2 text-[11px]',
      },
    },
    defaultVariants: {
      variant: 'outline',
      size: 'default',
    },
  }
)

const Button = React.forwardRef(({ className, variant, size, asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot : 'button'
  const ariaLabel = props['aria-label'] ?? (typeof props.title === 'string' ? props.title : undefined)
  return (
    <Comp
      className={cn(buttonVariants({ variant, size, className }))}
      ref={ref}
      {...props}
      aria-label={ariaLabel}
    />
  )
})
Button.displayName = 'Button'

export { Button, buttonVariants }
