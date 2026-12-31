import { W } from '../i18n'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog'

export function HelpDialog({ open, onOpen }: { open: boolean; onOpen: (v: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpen}>
      <DialogContent className="max-w-[380px] p-0" showCloseButton>
        <div className="help-body">
          <DialogTitle style={{ fontWeight: 700, fontSize: 15 }}>{W.helpTitle}</DialogTitle>
          <DialogDescription className="sr-only">{W.menu}</DialogDescription>
          <ol style={{ margin: '8px 0 10px', paddingLeft: 18, color: 'var(--muted)', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {W.steps.map((s, i) => <li key={i}>{s}</li>)}
          </ol>
          <ul>
            {W.helpKeys.map(([k, d]) => (
              <li key={k}><b><kbd style={{ font: '11px/1 ui-monospace, Menlo, monospace', background: 'var(--fill)', padding: '2px 5px', borderRadius: 4 }}>{k}</kbd></b> — {d}</li>
            ))}
          </ul>
        </div>
      </DialogContent>
    </Dialog>
  )
}
