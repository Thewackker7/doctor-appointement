'use client'

import { useState } from 'react'
import { CalendarDays, CheckCheck, Search, UserPlus, Users, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatTime, today, type AppointmentStatus } from '@/lib/care-data'
import { cn } from '@/lib/utils'
import { useCare } from './care-store'
import { Card, EmptyState, Field, SectionHeader, StatCard, StatusBadge, inputClass } from './primitives'

const statuses: (AppointmentStatus | 'all')[] = ['all', 'waiting', 'serving', 'completed', 'skipped', 'cancelled']

export function ReceptionView() {
  const { doctors, appointments, setStatus, reschedule, book } = useCare()
  const [doctorId, setDoctorId] = useState('all')
  const [date, setDate] = useState(today)
  const [status, setStatusFilter] = useState<AppointmentStatus | 'all'>('all')
  const [query, setQuery] = useState('')
  const [walkInOpen, setWalkInOpen] = useState(false)
  const [notice, setNotice] = useState('')

  const dayAppts = appointments.filter((a) => a.date === date)
  const rows = dayAppts
    .filter((a) => (doctorId === 'all' || a.doctorId === doctorId) && (status === 'all' || a.status === status) && a.patientName.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => a.time.localeCompare(b.time))

  return (
    <>
      <section aria-label="Summary" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Appointments" value={dayAppts.length} icon={<CalendarDays className="size-4" />} />
        <StatCard label="Waiting" value={dayAppts.filter((a) => a.status === 'waiting').length} icon={<Users className="size-4" />} />
        <StatCard label="Completed" value={dayAppts.filter((a) => a.status === 'completed').length} icon={<CheckCheck className="size-4" />} />
        <StatCard label="Cancelled" value={dayAppts.filter((a) => a.status === 'cancelled').length} icon={<XCircle className="size-4" />} />
      </section>

      <section className="flex flex-col gap-4">
        <SectionHeader
          title="Patients"
          description="Filter, cancel, or reschedule appointments."
          action={
            <Button onClick={() => setWalkInOpen((o) => !o)} className="h-10 rounded-xl">
              <UserPlus />
              Register walk-in
            </Button>
          }
        />

        {notice && (
          <p role="status" className="rounded-xl bg-success/10 px-4 py-3 text-sm text-success">
            {notice}
          </p>
        )}

        {walkInOpen && (
          <Card className="p-5">
            <form
              className="grid gap-4 sm:grid-cols-3 sm:items-end"
              onSubmit={async (e) => {
                e.preventDefault()
                const fd = new FormData(e.currentTarget)
                const name = String(fd.get('walkin-name')).trim()
                const doc = String(fd.get('walkin-doctor'))
                if (!name) return
                try {
                  const appt = await book({ patientId: crypto.randomUUID(), patientName: name, doctorId: doc, date: today })
                  setNotice(`${name} added to ${doctors.find((d) => d.id === doc)?.name}'s queue with token ${appt.token}.`)
                  setWalkInOpen(false)
                  setDate(today)
                } catch { /* The dashboard displays the API error. */ }
              }}
            >
              <Field label="Patient name" htmlFor="walkin-name">
                <input id="walkin-name" name="walkin-name" className={inputClass} placeholder="Full name" required />
              </Field>
              <Field label="Doctor" htmlFor="walkin-doctor">
                <select id="walkin-doctor" name="walkin-doctor" className={inputClass}>
                  {doctors.filter((d) => d.available).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} — {d.specialization}
                    </option>
                  ))}
                </select>
              </Field>
              <Button type="submit" className="h-11 rounded-xl">
                Add to queue
              </Button>
            </form>
          </Card>
        )}

        <Card className="overflow-hidden">
          <div className="grid gap-3 border-b p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <label htmlFor="patient-search" className="sr-only">Search patients</label>
              <input id="patient-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search patient" className={cn(inputClass, 'pl-10')} />
            </div>
            <label className="sr-only" htmlFor="filter-doctor">Doctor</label>
            <select id="filter-doctor" value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className={inputClass}>
              <option value="all">All doctors</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <label className="sr-only" htmlFor="filter-date">Date</label>
            <input id="filter-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
            <label className="sr-only" htmlFor="filter-status">Status</label>
            <select id="filter-status" value={status} onChange={(e) => setStatusFilter(e.target.value as AppointmentStatus | 'all')} className={cn(inputClass, 'capitalize')}>
              {statuses.map((s) => (
                <option key={s} value={s}>{s === 'all' ? 'All statuses' : s}</option>
              ))}
            </select>
          </div>

          {rows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-2xl text-sm">
                <thead className="bg-muted/60 text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-medium">Token</th>
                    <th scope="col" className="px-5 py-3 font-medium">Patient</th>
                    <th scope="col" className="px-5 py-3 font-medium">Doctor</th>
                    <th scope="col" className="px-5 py-3 font-medium">Time</th>
                    <th scope="col" className="px-5 py-3 font-medium">Status</th>
                    <th scope="col" className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((a) => {
                    const doc = doctors.find((d) => d.id === a.doctorId)
                    const editable = a.status === 'waiting'
                    return (
                      <tr key={a.id} className="transition-colors hover:bg-muted/40">
                        <td className="px-5 py-3.5 font-heading font-semibold tabular-nums">{String(a.token).padStart(2, '0')}</td>
                        <td className="px-5 py-3.5 font-medium">{a.patientName}</td>
                        <td className="px-5 py-3.5 text-muted-foreground">{doc?.name}</td>
                        <td className="px-5 py-3.5 tabular-nums">{formatTime(a.time)}</td>
                        <td className="px-5 py-3.5"><StatusBadge status={a.status} /></td>
                        <td className="px-5 py-3.5">
                          {editable ? (
                            <div className="flex justify-end gap-2">
                              <Button
                                variant="outline"
                                className="h-8 rounded-lg"
                                onClick={async () => {
                                  const next = new Date(`${a.date}T00:00:00`)
                                  next.setDate(next.getDate() + 1)
                                  try { await reschedule(a.id, next.toISOString().slice(0, 10)); setNotice(`${a.patientName} moved to the next day.`) }
                                  catch { /* The dashboard displays the API error. */ }
                                }}
                              >
                                Reschedule
                              </Button>
                              <Button variant="destructive" className="h-8 rounded-lg" onClick={async () => { try { await setStatus(a.id, 'cancelled') } catch { /* The dashboard displays the API error. */ } }}>
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <span className="block text-right text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-5">
              <EmptyState title="No matching appointments" description="Try another date, doctor, or status." />
            </div>
          )}
        </Card>
      </section>
    </>
  )
}
