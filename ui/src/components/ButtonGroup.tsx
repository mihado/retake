import type { ReactNode, Ref } from 'react'

export type BtnOption = {
  key: string
  label?: ReactNode
  text?: string
  ariaLabel?: string
  title?: string
  active?: boolean
  disabled?: boolean
  round?: boolean
  wide?: boolean
  ref?: Ref<HTMLButtonElement>
  onClick?: () => void
}

/** ONE button group for the header (separate white buttons, 4 px apart) and for choices like To do / Fixed / All (a segmented control). */
export function ButtonGroup({ options, attached = false, ariaLabel, className }: {
  options: BtnOption[]
  attached?: boolean
  ariaLabel?: string
  className?: string
}) {
  return (
    <div className={`btngroup${attached ? ' attached' : ' separate'}${className ? ` ${className}` : ''}`} role="group" aria-label={ariaLabel}>
      {options.map((o) => (
        <button
          key={o.key}
          ref={o.ref}
          type="button"
          className={`bgbtn${o.round ? ' round' : ''}${o.wide ? ' wide' : ''}${o.active ? ' on' : ''}`}
          aria-label={o.ariaLabel || o.title || o.text}
          aria-pressed={o.active != null ? !!o.active : undefined}
          title={o.title}
          disabled={o.disabled}
          onClick={o.onClick}
        >
          {o.text != null && <span className="bgt">{o.text}</span>}
          {o.label != null && o.label}
        </button>
      ))}
    </div>
  )
}
