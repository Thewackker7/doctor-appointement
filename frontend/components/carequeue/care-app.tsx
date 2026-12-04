'use client'

import { useState } from 'react'
import { CalendarDays, ClipboardList, History, LayoutDashboard, ListOrdered, Stethoscope, UsersRound } from 'lucide-react'
import type { Role } from '@/lib/care-data'
import { AdminView } from './admin-view'
import { CareProvider, useCare } from './care-store'
import { DashboardShell, type NavItem } from './dashboard-shell'
import { DoctorView } from './doctor-view'
import { LoginScreen } from './login-screen'
import { PatientView } from './patient-view'
import { ReceptionView } from './reception-view'

const navByRole: Record<Role, NavItem[]> = {
  patient: [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'doctors', label: 'Find a doctor', icon: Stethoscope },
    { id: 'appointments', label: 'My appointments', icon: CalendarDays },
  ],
  doctor: [
    { id: 'queue', label: 'Today’s queue', icon: ListOrdered },
    { id: 'history', label: 'Patient history', icon: History },
  ],
  receptionist: [{ id: 'desk', label: 'Front desk', icon: ClipboardList }],
  admin: [{ id: 'team', label: 'Care team', icon: UsersRound }],
}

function Dashboard({ role }: { role: Role }) {
  const nav = navByRole[role]
  const [page, setPage] = useState(nav[0].id)
  const title = nav.find((n) => n.id === page)?.label ?? ''

  return (
    <DashboardShell nav={nav} active={page} onNavigate={setPage} title={title}>
      {role === 'patient' && <PatientView page={page} onNavigate={setPage} />}
      {role === 'doctor' && <DoctorView page={page} />}
      {role === 'receptionist' && <ReceptionView />}
      {role === 'admin' && <AdminView />}
    </DashboardShell>
  )
}

function Router() {
  const { user, ready } = useCare()
  if (!ready) return <main className="grid min-h-dvh place-items-center text-sm text-muted-foreground">Loading your CareQueue…</main>
  if (!user) return <LoginScreen />
  return <Dashboard key={user.id} role={user.role} />
}

export function CareApp() {
  return (
    <CareProvider>
      <Router />
    </CareProvider>
  )
}
