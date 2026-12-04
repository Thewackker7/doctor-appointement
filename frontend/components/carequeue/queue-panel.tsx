import { Clock, Users } from 'lucide-react'
import type { Appointment, Doctor } from '@/lib/care-data'
import { Card } from './primitives'

export function getQueue(appointments: Appointment[], doctorId: string, date: string) {
  return appointments
    .filter((a) => a.doctorId === doctorId && a.date === date && a.status !== 'cancelled')
    .sort((a, b) => a.token - b.token)
}

export function QueuePanel({
  doctor,
  appointments,
  date,
  myToken,
}: {
  doctor: Doctor
  appointments: Appointment[]
  date: string
  myToken?: number
}) {
  const queue = getQueue(appointments, doctor.id, date)
  const serving = queue.find((a) => a.status === 'serving')
  const waiting = queue.filter((a) => a.status === 'waiting')
  const ahead = myToken ? waiting.filter((a) => a.token < myToken).length : waiting.length
  const wait = ahead * doctor.minutes + (serving ? Math.round(doctor.minutes / 2) : 0)
  const done = queue.filter((a) => a.status === 'completed' || a.status === 'skipped').length
  const progress = queue.length ? Math.round((done / queue.length) * 100) : 0

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b px-5 py-4">
        <div className="flex flex-col">
          <span className="text-sm font-medium">Live queue</span>
          <span className="text-xs text-muted-foreground">
            {doctor.name} · Room {doctor.room}
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
          <span aria-hidden className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-success" />
          </span>
          Updating live
        </span>
      </div>

      <div className="flex flex-col items-center gap-2 bg-secondary/60 px-5 py-8 text-center">
        <span className="text-xs font-medium uppercase tracking-widest text-secondary-foreground">Now serving</span>
        <span aria-live="polite" className="font-heading text-7xl font-semibold tabular-nums tracking-tight text-primary sm:text-8xl">
          {serving ? String(serving.token).padStart(2, '0') : '--'}
        </span>
        {myToken ? (
          <span className="rounded-full bg-card px-3 py-1 text-xs font-medium shadow-xs">
            Your token · <span className="tabular-nums">{String(myToken).padStart(2, '0')}</span>
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">{serving ? 'In consultation' : 'Waiting for the next patient'}</span>
        )}
      </div>

      <div className="flex flex-col gap-4 p-5">
        <div className="grid grid-cols-2 gap-3">
          <div className="flex items-center gap-3 rounded-xl bg-muted px-3 py-3">
            <Users className="size-4 text-muted-foreground" aria-hidden />
            <div className="flex flex-col">
              <span className="font-heading text-lg font-semibold tabular-nums">{ahead}</span>
              <span className="text-xs text-muted-foreground">{myToken ? 'Ahead of you' : 'Waiting'}</span>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-muted px-3 py-3">
            <Clock className="size-4 text-muted-foreground" aria-hidden />
            <div className="flex flex-col">
              <span className="font-heading text-lg font-semibold tabular-nums">~{wait}m</span>
              <span className="text-xs text-muted-foreground">Est. wait</span>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Today&apos;s progress</span>
            <span className="tabular-nums">
              {done}/{queue.length} seen
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Queue progress">
            <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </div>
    </Card>
  )
}
