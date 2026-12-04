'use client'

import { CheckCheck, Clock, PhoneCall, SkipForward, Users, UserCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatDate, formatTime, today } from '@/lib/care-data'
import { cn } from '@/lib/utils'
import { useCare } from './care-store'
import { Avatar, Card, EmptyState, SectionHeader, StatCard, StatusBadge, initialsOf } from './primitives'
import { QueuePanel, getQueue } from './queue-panel'

export function DoctorView({ page }: { page: string }) {
  const { user, doctors, appointments, callNext, setStatus } = useCare()
  const doctor = doctors.find((d) => d.id === user?.doctorId)
  if (!doctor) return <EmptyState title="No doctor profile" description="Ask an admin to link your account to a doctor profile." />

  if (page === 'history') {
    const history = appointments
      .filter((a) => a.doctorId === doctor.id && ['completed', 'skipped', 'cancelled'].includes(a.status))
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
    return (
      <section className="flex flex-col gap-6">
        <SectionHeader title="Patient history" description="Completed, skipped, and cancelled visits." />
        <Card className="overflow-hidden">
          {history.length ? (
            <ul className="divide-y">
              {history.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <Avatar initials={initialsOf(a.patientName)} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium">{a.patientName}</span>
                    <span className="text-sm text-muted-foreground">
                      Token {a.token} · {formatDate(a.date)} · {formatTime(a.time)}
                    </span>
                  </div>
                  <StatusBadge status={a.status} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-5">
              <EmptyState title="No history yet" description="Finished visits will be listed here." />
            </div>
          )}
        </Card>
      </section>
    )
  }

  const queue = getQueue(appointments, doctor.id, today)
  const serving = queue.find((a) => a.status === 'serving')
  const waiting = queue.filter((a) => a.status === 'waiting')
  const completed = queue.filter((a) => a.status === 'completed').length

  return (
    <>
      <section aria-label="Summary" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Waiting" value={waiting.length} icon={<Users className="size-4" />} />
        <StatCard label="Now serving" value={serving ? `#${serving.token}` : '—'} icon={<UserCheck className="size-4" />} />
        <StatCard label="Completed" value={completed} icon={<CheckCheck className="size-4" />} />
        <StatCard label="Visit length" value={`${doctor.minutes}m`} hint={`Room ${doctor.room}`} icon={<Clock className="size-4" />} />
      </section>

      <section className="grid gap-6 lg:grid-cols-5">
        <div className="flex flex-col gap-4 lg:col-span-3">
          <SectionHeader title="Today’s queue" description="Call, skip, or complete patients in order." />
          {serving && (
            <Card className="flex flex-col gap-4 border-primary/40 bg-secondary/40 p-5 sm:flex-row sm:items-center">
              <Avatar initials={initialsOf(serving.patientName)} className="size-12 bg-primary text-primary-foreground" />
              <div className="flex flex-1 flex-col">
                <span className="text-xs font-medium uppercase tracking-widest text-secondary-foreground">In consultation</span>
                <span className="text-lg font-semibold">{serving.patientName}</span>
                <span className="text-sm text-muted-foreground">Token {serving.token} · {formatTime(serving.time)}</span>
              </div>
              <Button onClick={async () => { try { await setStatus(serving.id, 'completed') } catch { /* The dashboard displays the API error. */ } }} className="h-11 rounded-xl">
                <CheckCheck />
                Mark complete
              </Button>
            </Card>
          )}
          <Card className="overflow-hidden">
            {waiting.length ? (
              <ul className="divide-y">
                {waiting.map((a, i) => (
                  <li key={a.id} className={cn('flex flex-wrap items-center gap-3 px-5 py-4', i === 0 && 'bg-accent/40')}>
                    <span className="flex size-10 items-center justify-center rounded-xl bg-muted font-heading font-semibold tabular-nums">
                      {String(a.token).padStart(2, '0')}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">{a.patientName}</span>
                      <span className="text-sm text-muted-foreground">{formatTime(a.time)}{i === 0 && ' · Up next'}</span>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={async () => { try { await setStatus(a.id, 'skipped') } catch { /* The dashboard displays the API error. */ } }} className="h-9 rounded-lg" aria-label={`Skip ${a.patientName}`}>
                        <SkipForward />
                        <span className="hidden sm:inline">Skip</span>
                      </Button>
                      <Button onClick={async () => { try { await callNext(doctor.id, a.id) } catch { /* The dashboard displays the API error. */ } }} className="h-9 rounded-lg" aria-label={`Call ${a.patientName}`}>
                        <PhoneCall />
                        Call
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-5">
                <EmptyState title="Queue is clear" description="No one is waiting right now." />
              </div>
            )}
          </Card>
        </div>
        <div className="flex flex-col gap-4 lg:col-span-2">
          <SectionHeader title="Waiting room display" />
          <QueuePanel doctor={doctor} appointments={appointments} date={today} />
        </div>
      </section>
    </>
  )
}
