import type { InputHTMLAttributes, ReactNode, Ref } from 'react'
import { cn } from '../../utils/cn'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  hint?: string
  leftIcon?: ReactNode
  ref?: Ref<HTMLInputElement>
}

/** Accessible labeled text/number input with optional icon, hint, and validation error. */
export function Input({
  id,
  label,
  error,
  hint,
  leftIcon,
  className,
  ref,
  ...props
}: InputProps) {
  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={id}
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
        >
          {label}
        </label>
      )}
      <div className="relative">
        {leftIcon && (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
            {leftIcon}
          </span>
        )}
        <input
          ref={ref}
          id={id}
          aria-invalid={error ? 'true' : undefined}
          className={cn(
            'w-full rounded-lg border bg-white py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500',
            leftIcon ? 'pl-10 pr-3.5' : 'px-3.5',
            error ? 'border-red-400 focus:border-red-500' : 'border-slate-200',
            className,
          )}
          {...props}
        />
      </div>
      {error && <p className="mt-1 text-xs font-medium text-red-600">{error}</p>}
      {!error && hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  )
}
