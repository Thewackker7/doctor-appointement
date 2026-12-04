'use client'

import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatDate, formatTime, today, type Appointment, type Doctor } from '@/lib/care-data'
import { Avatar, Field, inputClass } from './primitives'

export function BookingDialog({
  doctor,
  onClose,
  onConfirm,
}: {
  doctor: Doctor | null
  onClose: () => void
  onConfirm: (doctor: Doctor, date: string) => Promise<Appointment>
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [date, setDate] = useState(today)
  const [booked, setBooked] = useState<Appointment | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (doctor && !el.open) {
      setDate(today)
      setBooked(null)
      setError('')
      el.showModal()
    }
    if (!doctor && el.open) el.close()
  }, [doctor])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-3xl border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-foreground/30 backdrop:backdrop-blur-sm"
    >
      {doctor && (
        <div className="flex flex-col gap-6 p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <Avatar initials={doctor.initials} />
              <div className="flex flex-col">
                <h2 className="font-semibold">{booked ? 'You’re booked in' : `Book with ${doctor.name}`}</h2>
                <p className="text-sm text-muted-foreground">
                  {doctor.specialization} · Room {doctor.room}
                </p>
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted">
              <X className="size-5" />
            </button>
          </div>

          {booked ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl bg-secondary/60 px-4 py-6 text-center">
              <CheckCircle2 className="size-8 text-success" aria-hidden />
              <span className="text-xs font-medium uppercase tracking-widest text-secondary-foreground">Your token</span>
              <span className="font-heading text-6xl font-semibold tabular-nums text-primary">{String(booked.token).padStart(2, '0')}</span>
              <span className="text-sm text-muted-foreground">
                {formatDate(booked.date)} · approx. {formatTime(booked.time)}
              </span>
            </div>
          ) : (
            <form
              className="flex flex-col gap-5"
              onSubmit={async (e) => {
                e.preventDefault()
                setSaving(true)
                setError('')
                try { setBooked(await onConfirm(doctor, date)) }
                catch (e) { setError(e instanceof Error ? e.message : 'Could not book this visit.') }
                finally { setSaving(false) }
              }}
            >
              <Field label="Visit date" htmlFor="visit-date">
                <input id="visit-date" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} required />
              </Field>
              <p className="rounded-xl bg-muted px-3.5 py-3 text-sm leading-relaxed text-muted-foreground">
                Your token number is assigned automatically. You can follow your place in line live from the dashboard.
              </p>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button type="submit" disabled={saving} className="h-11 rounded-xl">
                {saving ? 'Saving your visit…' : 'Confirm booking'}
              </Button>
            </form>
          )}

          {booked && (
            <Button onClick={onClose} variant="outline" className="h-11 rounded-xl">
              Done
            </Button>
          )}
        </div>
      )}
    </dialog>
  )
}
