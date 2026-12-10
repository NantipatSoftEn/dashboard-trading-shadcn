import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type NumberFieldProps = {
  id: string
  label: string
  hint?: string
  value: number
  step?: number
  min?: number
  integer?: boolean
  onChange: (value: number) => void
}

/** A number box that lets the person clear it while typing. */
export function NumberField({
  id,
  label,
  hint,
  value,
  step,
  min = 0,
  integer,
  onChange,
}: NumberFieldProps) {
  const [text, setText] = useState(String(value))
  const [shown, setShown] = useState(value)

  // The value changed from outside (URL, account balance): show it.
  if (shown !== value) {
    setShown(value)
    if (Number(text) !== value) setText(String(value))
  }

  return (
    <div className='grid content-start gap-1.5'>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type='number'
        inputMode={integer ? 'numeric' : 'decimal'}
        step={step}
        min={min}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          const n = Number(e.target.value)
          const next = integer ? Math.floor(n) : n
          if (e.target.value !== '' && Number.isFinite(next) && next > min) {
            onChange(next)
          }
        }}
        onBlur={() => setText(String(value))}
        className='tabular-nums'
      />
      {hint && <p className='text-xs text-muted-foreground'>{hint}</p>}
    </div>
  )
}
