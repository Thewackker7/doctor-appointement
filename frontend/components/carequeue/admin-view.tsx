'use client'

import { useState } from 'react'
import { UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { roleLabels, type Role } from '@/lib/care-data'
import { cn } from '@/lib/utils'
import { useCare } from './care-store'
import { DoctorCard } from './doctor-card'
import { Card, Field, SectionHeader, inputClass } from './primitives'

export function AdminView() {
  const { doctors, departments, addDoctor } = useCare()
  const [role, setRole] = useState<Exclude<Role, 'patient'>>('doctor')
  const [notice, setNotice] = useState('')

  return (
    <section className="grid gap-6 lg:grid-cols-5">
      <div className="flex flex-col gap-4 lg:col-span-3">
        <SectionHeader title="Care team" description={`${doctors.length} doctors across ${new Set(doctors.map((d) => d.specialization)).size} departments.`} />
        <div className="grid gap-4 sm:grid-cols-2">
          {doctors.map((d) => (
            <DoctorCard key={d.id} doctor={d} />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:col-span-2">
        <SectionHeader title="Add a staff account" />
        <Card className="p-5 lg:sticky lg:top-24">
          <form
            className="flex flex-col gap-4"
            onSubmit={async (e) => {
              e.preventDefault()
              const form = e.currentTarget
              const fd = new FormData(form)
              const name = String(fd.get('staff-name')).trim()
              try {
                await addDoctor({
                  name: role === 'doctor' && !name.startsWith('Dr') ? `Dr. ${name}` : name,
                  email: String(fd.get('staff-email')).trim(),
                  password: String(fd.get('staff-password')),
                  role,
                  specialization: role === 'doctor' ? String(fd.get('department')).trim() : '',
                  room: role === 'doctor' ? String(fd.get('room')).trim() : '—',
                  minutes: Number(fd.get('minutes')) || 15,
                  available: true,
                })
                setNotice(`${roleLabels[role]} account created for ${name}.`)
                form.reset()
              } catch {
                // The dashboard displays the API error banner.
              }
            }}
          >
            <div role="radiogroup" aria-label="Account type" className="grid grid-cols-3 rounded-xl bg-muted p-1">
              {(['doctor', 'receptionist', 'admin'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={role === r}
                  onClick={() => setRole(r)}
                  className={cn('h-9 rounded-lg text-xs font-medium sm:text-sm', role === r ? 'bg-card shadow-sm' : 'text-muted-foreground')}
                >
                  {roleLabels[r]}
                </button>
              ))}
            </div>
            <Field label="Full name" htmlFor="staff-name">
              <input id="staff-name" name="staff-name" className={inputClass} required />
            </Field>
            <Field label="Email" htmlFor="staff-email">
              <input id="staff-email" name="staff-email" type="email" className={inputClass} required />
            </Field>
            <Field label="Temporary password" htmlFor="staff-password">
              <input id="staff-password" name="staff-password" type="password" minLength={12} autoComplete="new-password" className={inputClass} required />
            </Field>
            {role === 'doctor' && (
              <>
                <Field label="Department" htmlFor="department">
                  <select id="department" name="department" className={inputClass} required>
                    {departments.map((department) => <option key={department.id} value={department.name}>{department.name}</option>)}
                  </select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Room" htmlFor="room">
                    <input id="room" name="room" className={inputClass} placeholder="B-210" required />
                  </Field>
                  <Field label="Visit (min)" htmlFor="minutes">
                    <input id="minutes" name="minutes" type="number" min={5} max={90} step={5} defaultValue={15} className={inputClass} />
                  </Field>
                </div>
              </>
            )}
            {notice && (
              <p role="status" className="rounded-xl bg-success/10 px-3.5 py-2.5 text-sm text-success">
                {notice}
              </p>
            )}
            <Button type="submit" className="h-11 rounded-xl">
              <UserPlus />
              Create account
            </Button>
          </form>
        </Card>
      </div>
    </section>
  )
}
