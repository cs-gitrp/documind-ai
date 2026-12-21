'use client'

import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

interface ConfirmOptions {
  title: string
  description?: string
  confirmLabel?: string
  destructive?: boolean
}

type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>

const ConfirmContext = createContext<ConfirmFn | null>(null)

/** Promise-based confirm dialog: `if (await confirm({...})) doIt()`. */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null)
  const resolver = useRef<((v: boolean) => void) | null>(null)

  const confirm = useCallback<ConfirmFn>((o) => {
    setOpts(o)
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve
    })
  }, [])

  const close = (value: boolean) => {
    resolver.current?.(value)
    resolver.current = null
    setOpts(null)
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog open={!!opts} onOpenChange={(open) => !open && close(false)}>
        <DialogContent showCloseButton={false} className="sm:max-w-md">
          <div className="flex gap-4">
            {opts?.destructive && (
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                <AlertTriangle className="size-5" />
              </div>
            )}
            <div className="space-y-1.5">
              <DialogTitle className="font-display text-[1.45rem]">{opts?.title}</DialogTitle>
              {opts?.description && (
                <DialogDescription className="leading-relaxed text-muted-foreground">
                  {opts.description}
                </DialogDescription>
              )}
            </div>
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="outline" size="lg" className="rounded-full px-4" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button
              size="lg"
              autoFocus
              onClick={() => close(true)}
              className={
                opts?.destructive
                  ? 'rounded-full bg-destructive px-4 text-white hover:bg-destructive/90'
                  : 'rounded-full bg-ink px-4 text-ink-foreground hover:bg-ink/85'
              }
            >
              {opts?.confirmLabel || 'Confirm'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </ConfirmContext.Provider>
  )
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext)
  if (!ctx) throw new Error('useConfirm must be used inside ConfirmProvider')
  return ctx
}
