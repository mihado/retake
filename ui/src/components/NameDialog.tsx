import { useEffect, useRef, useState } from 'react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog'
import { W } from '../i18n'
import { currentAuthor, resolveName } from '../data'

export function NameDialog({ open, onOpen, onDone }: { open: boolean; onOpen: (v: boolean) => void; onDone?: (name: string) => void }) {
  const [name, setName] = useState(() => currentAuthor())
  const ref = useRef<HTMLInputElement | null>(null)
  useEffect(() => {
    if (open) {
      setName(currentAuthor())
      window.setTimeout(() => ref.current?.focus(), 50)
    }
  }, [open])
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const n = resolveName(name)
    if (!n) return
    onOpen(false)
    onDone?.(n)
  }
  return (
    <Dialog open={open} onOpenChange={onOpen}>
      <DialogContent className="max-w-[360px] p-0" showCloseButton closeLabel={W.close}>
        <form className="help-body" onSubmit={submit}>
          <DialogTitle style={{ fontWeight: 700, fontSize: 15 }}>{W.who}</DialogTitle>
          <DialogDescription className="sr-only">{W.who}</DialogDescription>
          <input
            ref={ref}
            className="name-input"
            value={name}
            maxLength={40}
            autoComplete="name"
            aria-label={W.who}
            onChange={(e) => setName(e.target.value)}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 10 }}>
            <button className="btn small primary" type="submit" disabled={!name.trim()}>{W.ok}</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
