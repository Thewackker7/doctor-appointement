import type { ComponentProps, ReactNode } from 'react'
import type { AppointmentStatus } from '@/lib/care-data'
import { cn } from '@/lib/utils'

export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('rounded-2xl border bg-card text-card-foreground shadow-xs', className)} {...props} />
}

export function SectionHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-lg font-bold tracking-tight text-balance">{title}</h2>
        {description && <p className="text-sm text-muted-foreground text-pretty">{description}</p>}
      </div>
      {action}
    </div>
  )
}

const statusStyles: Record<AppointmentStatus, string> = {
  waiting: 'bg-accent text-accent-foreground',
  serving: 'bg-primary text-primary-foreground',
  completed: 'bg-success/15 text-success',
  skipped: 'bg-muted text-muted-foreground',
  cancelled: 'bg-destructive/10 text-destructive',
  rescheduled: 'bg-muted text-muted-foreground',
}

const statusLabels: Record<AppointmentStatus, string> = {
  waiting: 'Waiting',
  serving: 'Now serving',
  completed: 'Completed',
  skipped: 'Skipped',
  cancelled: 'Cancelled',
  rescheduled: 'Rescheduled',
}

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', statusStyles[status])}>
      {status === 'serving' && <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-current" />}
      {statusLabels[status]}
    </span>
  )
}

export function StatCard({ label, value, hint, icon }: { label: string; value: ReactNode; hint?: string; icon: ReactNode }) {
  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{label}</span>
        <span className="flex size-9 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">{icon}</span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="font-heading text-3xl font-semibold tracking-tight">{value}</span>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </div>
    </Card>
  )
}

export function Avatar({ initials, className }: { initials: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary font-heading text-sm font-semibold text-secondary-foreground',
        className,
      )}
    >
      {initials}
    </span>
  )
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-xl border border-dashed px-6 py-10 text-center">
      <p className="font-medium">{title}</p>
      <p className="text-sm text-muted-foreground text-pretty">{description}</p>
    </div>
  )
}

export const inputClass =
  'h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/20'

export function Field({ label, htmlFor, children, hint }: { label: string; htmlFor: string; children: ReactNode; hint?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
        {hint && <span className="ml-1 font-normal text-muted-foreground">{hint}</span>}
      </label>
      {children}
    </div>
  )
}

export function initialsOf(name: string) {
  return name
    .replace(/^Dr\.?\s*/i, '')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}
