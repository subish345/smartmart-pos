import { FlaskConical } from 'lucide-react'

/** Explicit banner indicating when SmartMart POS is running in Demonstration Mode. */
export function DemoBanner() {
  return (
    <div
      role="note"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-5 py-2 text-xs text-amber-900 md:px-8"
    >
      <div className="flex items-center gap-2 font-medium">
        <FlaskConical size={15} className="shrink-0 text-amber-700" />
        <span>
          <strong>Demonstration Mode:</strong> Running with local sample supermarket data (not connected to live Supabase production database).
        </span>
      </div>
      <span className="rounded bg-amber-200/70 px-2 py-0.5 font-semibold text-amber-900">
        DEMO ENVIRONMENT
      </span>
    </div>
  )
}
