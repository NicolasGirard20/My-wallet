import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Runs a callback after React commits and the browser paints the next frame.
 * Used to ensure success toasts appear only after changes are visible on screen.
 */
export function afterNextPaint(callback: () => void): void {
  if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
    callback()
    return
  }
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(callback)
  })
}
