import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useT } from '../../i18n/index.jsx'

const Dialog = DialogPrimitive.Root
const DialogTrigger = DialogPrimitive.Trigger
const DialogPortal = DialogPrimitive.Portal
const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      'fixed inset-0 z-50 bg-[#0a0a0c]/75 backdrop-blur-[6px]',
      'animate-in fade-in-0',
      className
    )}
    {...props}
  />
))
DialogOverlay.displayName = 'DialogOverlay'

let notesPanelActiveUntil = 0
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', (e) => {
    if (e.target instanceof Element && e.target.closest('[data-notes-panel]')) {
      notesPanelActiveUntil = Date.now() + 500
    }
  }, true)
}

function isNotesPanelTarget(event) {
  if (event.target instanceof Element && event.target.closest('[data-notes-panel]')) return true
  return Date.now() < notesPanelActiveUntil
}

const DialogContent = React.forwardRef(({ className, children, onPointerDownOutside, onInteractOutside, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-6 pb-6 pointer-events-none"
      style={{ paddingTop: 'calc(var(--topbar-h) + var(--shell-gap) * 3)' }}
    >
      <DialogPrimitive.Content
        ref={ref}
        onPointerDownOutside={(e) => { if (isNotesPanelTarget(e)) e.preventDefault(); else onPointerDownOutside?.(e) }}
        onInteractOutside={(e) => { if (isNotesPanelTarget(e)) e.preventDefault(); else onInteractOutside?.(e) }}
        className={cn(
          'pointer-events-auto',
          'w-full max-w-[560px] max-h-full flex flex-col',
          'rounded-lg border border-white/[0.16] overflow-hidden',
          'bg-surface-high/95',
          'shadow-[0_12px_56px_rgba(0,0,0,0.6)]',
          'data-[state=open]:animate-in data-[state=closed]:animate-out',
          'data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
          'data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
          className
        )}
        {...props}
      >
        {children}
      </DialogPrimitive.Content>
    </div>
  </DialogPortal>
))
DialogContent.displayName = DialogPrimitive.Content.displayName

const DialogHeader = ({ className, ...props }) => (
  <div
    className={cn('flex items-center justify-between px-6 py-[18px] border-b border-white/[0.13] flex-shrink-0', className)}
    {...props}
  />
)

const DialogTitle = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn('font-display text-base font-semibold text-on-surface', className)}
    {...props}
  />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogBody = ({ className, ...props }) => (
  <div className={cn('p-6 flex flex-col gap-3.5 overflow-y-auto flex-1', className)} {...props} />
)

const DialogFooter = ({ className, ...props }) => (
  <div
    className={cn('px-6 py-3.5 border-t border-white/[0.13] flex justify-end gap-2.5 flex-shrink-0', className)}
    {...props}
  />
)

const DialogCloseButton = React.forwardRef(({ className, ...props }, ref) => {
  const { t } = useT()
  return (
  <DialogPrimitive.Close
    ref={ref}
    aria-label={t('common.close')}
    title={t('common.close')}
    className={cn(
      'w-[30px] h-[30px] rounded-md flex items-center justify-center',
      'text-on-s3 hover:bg-white/[0.08] hover:text-on-surface transition-all',
      className
    )}
    {...props}
  >
    <X size={18} aria-hidden="true" />
  </DialogPrimitive.Close>
  )
})
DialogCloseButton.displayName = 'DialogCloseButton'

export {
  Dialog, DialogTrigger, DialogPortal, DialogOverlay, DialogClose,
  DialogContent, DialogHeader, DialogTitle, DialogBody, DialogFooter, DialogCloseButton,
}
