'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { LogOut, Menu, X, type LucideIcon } from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'
import { roleLabels } from '@/lib/care-data'
import { cn } from '@/lib/utils'
import { useCare } from './care-store'
import { Logo } from './login-screen'
import { Avatar, initialsOf } from './primitives'

export type NavItem = { id: string; label: string; icon: LucideIcon }

export function DashboardShell({
  nav,
  active,
  onNavigate,
  title,
  children,
}: {
  nav: NavItem[]
  active: string
  onNavigate: (id: string) => void
  title: string
  children: ReactNode
}) {
  const { user, signOut, error, clearError } = useCare()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!user) return null
  const dateLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

  const sidebar = (
    <div className="flex h-full flex-col gap-8 p-5">
      <div className="flex items-center justify-between">
        <Logo />
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 text-muted-foreground hover:bg-muted lg:hidden" aria-label="Close menu">
          <X className="size-5" />
        </button>
      </div>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-1">
        {nav.map((item) => {
          const Icon = item.icon
          const isActive = item.id === active
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id)
                setOpen(false)
              }}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
                isActive ? 'bg-secondary text-secondary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Icon className="size-4.5" aria-hidden />
              {item.label}
            </button>
          )
        })}
      </nav>
      <div className="flex flex-col gap-3 rounded-2xl border bg-background p-3">
        <div className="flex items-center gap-3">
          <Avatar initials={initialsOf(user.name)} />
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium">{user.name}</span>
            <span className="truncate text-xs text-muted-foreground">{roleLabels[user.role]}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="flex h-9 items-center justify-center gap-2 rounded-lg text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <LogOut className="size-4" aria-hidden />
          Sign out
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-68 shrink-0 border-r bg-card lg:block">{sidebar}</aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-foreground/30 backdrop-blur-sm animate-in fade-in" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-72 max-w-[85vw] bg-card shadow-xl animate-in slide-in-from-left duration-200">{sidebar}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b bg-background/80 px-4 py-3 backdrop-blur-md sm:px-8 sm:py-4">
          <button type="button" onClick={() => setOpen(true)} className="rounded-lg p-2 text-foreground hover:bg-muted lg:hidden" aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <div className="flex min-w-0 flex-1 flex-col">
            <h1 className="truncate text-lg font-semibold tracking-tight sm:text-xl">{title}</h1>
            <p className="hidden text-xs text-muted-foreground sm:block">{dateLabel}</p>
          </div>
          <span className="hidden items-center gap-2 rounded-full bg-success/10 px-3 py-1.5 text-xs font-medium text-success sm:inline-flex">
            <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-success" />
            Live
          </span>
          <ThemeToggle />
        </header>
        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto flex max-w-6xl flex-col gap-8">
            {error && <button type="button" role="alert" onClick={clearError} className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-left text-sm text-destructive">{error} <span className="float-right">Dismiss</span></button>}
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
