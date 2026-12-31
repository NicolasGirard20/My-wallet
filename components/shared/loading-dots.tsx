"use client"

import { cn } from "@/lib/utils"

interface LoadingDotsProps {
  label?: string
  className?: string
}

/**
 * Renders a label followed by three smoothly animated ellipsis dots.
 */
export function LoadingDots({ label, className }: LoadingDotsProps) {
  return (
    <span className={cn("inline-flex items-baseline", className)}>
      {label}
      <span className="loading-dots inline-flex w-[1.15em] justify-start" aria-hidden="true">
        <span>.</span>
        <span>.</span>
        <span>.</span>
      </span>
    </span>
  )
}
