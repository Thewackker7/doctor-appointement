'use client'

import { useMemo, useState } from 'react'
import { CalendarCheck, CalendarDays, Clock, Hash, Search, Stethoscope } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatDate, formatTime, today, type Appointment, type Doctor } from '@/lib/care-data'
import { cn } from '@/lib/utils'
import { BookingDialog } from './booking-dialog'
import { useCare } from './care-store'
import { DoctorCard } from './doctor-card'
import { Card, EmptyState, SectionHeader, StatCard, StatusBadge, inputClass } from './primitives'
import { QueuePanel, getQueue } from './queue-panel'

export function PatientView({ page, onNavigate }: { page: string; onNavigate: (id: string) => void }) {
  const { user, doctors, appointments, book, setStatus } = useCare()
  const [bookingDoctor, setBookingDoctor] = useState<Doctor | null>(null)

  const mine = useMemo(
    () => appointments.filter((a) => a.patientId === user?.id).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
    [appointments, user?.id],
  )
  if (!user) return null

  const upcoming = mine.filter((a) => a.date >= today && (a.status === 'waiting' || a.status === 'serving'))
  const next = upcoming[0]
  const nextDoctor = next ? doctors.find((d) => d.id === next.doctorId) : undefined
  const ahead = next ? getQueue(appointments, next.doctorId, next.date).filter((a) => a.status === 'waiting' && a.token < next.token).length : 0
  const waitMin = nextDoctor ? ahead * nextDoctor.minutes : 0

  const dialog = (
    <BookingDialog
      doctor={bookingDoctor}
      onClose={() => setBookingDoctor(null)}
        onConfirm={(doctor, date) => book({ patientId: user.id, patientName: user.name, doctorId: doctor.id, date })}
    />
  )

  if (page === 'doctors') {
    return (
      <>
        <DoctorDirectory doctors={doctors} onBook={setBookingDoctor} />
        {dialog}
      </>
    )
  }

  if (page === 'appointments') {
    return (
      <>
        <AppointmentList appointments={mine} doctors={doctors} onCancel={(id) => { void setStatus(id, 'cancelled').catch(() => {}) }} onBookNew={() => onNavigate('doctors')} />
        {dialog}
      </>
    )
  }

  return (
    <>
      <section className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">Good to see you,</p>
        <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{user.name.split(' ')[0]}</h2>
        <p className="max-w-xl leading-relaxed text-muted-foreground text-pretty">
          {next && nextDoctor
            ? `Your next visit is with ${nextDoctor.name} on ${formatDate(next.date)} at ${formatTime(next.time)}.`
            : 'You have no upcoming visits. Find a doctor to book your next appointment.'}
        </p>
      </section>

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Upcoming visits" value={upcoming.length} icon={<CalendarDays className="size-4" />} />
        <StatCard label="Your token" value={next ? String(next.token).padStart(2, '0') : '—'} hint={next ? 'For your next visit' : undefined} icon={<Hash className="size-4" />} />
        <StatCard label="Estimated wait" value={next ? `${waitMin}m` : '—'} hint={next ? `${ahead} ahead of you` : undefined} icon={<Clock className="size-4" />} />
        <StatCard label="Visits completed" value={mine.filter((a) => a.status === 'completed').length} icon={<CalendarCheck className="size-4" />} />
      </section>

      <section className="grid gap-6 lg:grid-cols-5">
        <div className="flex flex-col gap-4 lg:col-span-3">
          <SectionHeader title="Next appointment" />
          {next && nextDoctor ? (
            <AppointmentRow appointment={next} doctor={nextDoctor} onCancel={() => { void setStatus(next.id, 'cancelled').catch(() => {}) }} highlight />
          ) : (
            <EmptyState title="Nothing booked yet" description="Pick a doctor and a date — we'll assign your token automatically." />
          )}
          <SectionHeader
            title="Available doctors"
            action={
              <Button variant="ghost" onClick={() => onNavigate('doctors')} className="h-9 rounded-lg text-primary">
                View all
              </Button>
            }
          />
          <div className="grid gap-4 sm:grid-cols-2">
            {doctors
              .filter((d) => d.available)
              .slice(0, 2)
              .map((d) => (
                <DoctorCard key={d.id} doctor={d} onBook={setBookingDoctor} />
              ))}
          </div>
        </div>
        <div className="flex flex-col gap-4 lg:col-span-2">
          <SectionHeader title="Your place in line" />
          {next && nextDoctor ? (
            <QueuePanel doctor={nextDoctor} appointments={appointments} date={next.date} myToken={next.token} />
          ) : (
            <EmptyState title="No active queue" description="Once you book for today, your live position shows up here." />
          )}
        </div>
      </section>
      {dialog}
    </>
  )
}

function DoctorDirectory({ doctors, onBook }: { doctors: Doctor[]; onBook: (d: Doctor) => void }) {
  const [query, setQuery] = useState('')
  const [spec, setSpec] = useState('All')
  const specs = ['All', ...Array.from(new Set(doctors.map((d) => d.specialization)))]
  const filtered = doctors.filter(
    (d) => (spec === 'All' || d.specialization === spec) && `${d.name} ${d.specialization}`.toLowerCase().includes(query.toLowerCase()),
  )

  return (
    <section className="flex flex-col gap-6">
      <SectionHeader title="Find a doctor" description="Browse specialists and book a visit in a couple of taps." />
      <div className="flex flex-col gap-3">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <label htmlFor="doctor-search" className="sr-only">
            Search doctors
          </label>
          <input id="doctor-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or specialty" className={cn(inputClass, 'pl-10')} />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by specialization">
          {specs.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={spec === s}
              onClick={() => setSpec(s)}
              className={cn(
                'h-9 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors',
                spec === s ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:text-foreground',
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      {filtered.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((d) => (
            <DoctorCard key={d.id} doctor={d} onBook={onBook} />
          ))}
        </div>
      ) : (
        <EmptyState title="No doctors match" description="Try a different name or specialization." />
      )}
    </section>
  )
}

function AppointmentList({
  appointments,
  doctors,
  onCancel,
  onBookNew,
}: {
  appointments: Appointment[]
  doctors: Doctor[]
  onCancel: (id: string) => void
  onBookNew: () => void
}) {
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming')
  const isUpcoming = (a: Appointment) => a.date >= today && (a.status === 'waiting' || a.status === 'serving')
  const list = appointments.filter((a) => (tab === 'upcoming' ? isUpcoming(a) : !isUpcoming(a)))

  return (
    <section className="flex flex-col gap-6">
      <SectionHeader
        title="My appointments"
        description="Upcoming visits and your history."
        action={
          <Button onClick={onBookNew} className="h-10 rounded-xl">
            <Stethoscope />
            Book a visit
          </Button>
        }
      />
      <div role="tablist" className="inline-flex w-fit rounded-xl bg-muted p-1">
        {(['upcoming', 'past'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn('h-9 rounded-lg px-4 text-sm font-medium capitalize', tab === t ? 'bg-card shadow-sm' : 'text-muted-foreground')}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-3">
        {list.length ? (
          list.map((a) => {
            const doctor = doctors.find((d) => d.id === a.doctorId)
            return doctor ? <AppointmentRow key={a.id} appointment={a} doctor={doctor} onCancel={() => onCancel(a.id)} /> : null
          })
        ) : (
          <EmptyState title={tab === 'upcoming' ? 'No upcoming visits' : 'No past visits yet'} description="Your appointments will appear here." />
        )}
      </div>
    </section>
  )
}

function AppointmentRow({
  appointment,
  doctor,
  onCancel,
  highlight,
}: {
  appointment: Appointment
  doctor: Doctor
  onCancel: () => void
  highlight?: boolean
}) {
  const canCancel = appointment.status === 'waiting' && appointment.date >= today
  return (
    <Card className={cn('flex flex-col gap-4 p-5 sm:flex-row sm:items-center', highlight && 'border-primary/30')}>
      <div className="flex size-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
        <span className="text-[10px] font-medium uppercase tracking-wider">Token</span>
        <span className="font-heading text-2xl font-semibold tabular-nums leading-none">{String(appointment.token).padStart(2, '0')}</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold">{doctor.name}</h3>
          <StatusBadge status={appointment.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          {doctor.specialization} · Room {doctor.room}
        </p>
        <p className="text-sm">
          {formatDate(appointment.date)} · {formatTime(appointment.time)}
        </p>
      </div>
      {canCancel && (
        <Button variant="outline" onClick={onCancel} className="h-10 rounded-xl sm:w-auto">
          Cancel visit
        </Button>
      )}
    </Card>
  )
}
