/**
 * Isolated desktop runtime bridge for Tauri 2.
 * Safely falls back to standard browser APIs when running on the web.
 */

interface TauriInternals {
  invoke?: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>
}

export function isTauriDesktop(): boolean {
  return (
    typeof window !== 'undefined' &&
    '__TAURI_INTERNALS__' in (window as unknown as Record<string, unknown>)
  )
}

export function printInvoiceDocument(): void {
  if (typeof window !== 'undefined') {
    window.print()
  }
}

export async function getDesktopRuntimeLabel(): Promise<string> {
  if (!isTauriDesktop()) {
    return 'Web Browser'
  }
  try {
    const internals = (window as unknown as { __TAURI_INTERNALS__?: TauriInternals })
      .__TAURI_INTERNALS__
    if (internals?.invoke) {
      const info = (await internals.invoke('get_desktop_runtime_info')) as {
        platform?: string
        arch?: string
      }
      return `Desktop (${info.platform ?? 'unknown'}/${info.arch ?? 'unknown'})`
    }
  } catch {
    // Fall back gracefully
  }
  return 'Desktop (Tauri 2)'
}
