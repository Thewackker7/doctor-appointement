'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, connectQueue } from '@/lib/api'
import { today, type Appointment, type AppointmentStatus, type Doctor, type Role, type User } from '@/lib/care-data'

type RawUser = { id: number; name: string; email: string; role: string }
type RawDoctor = { id: number; name: string; specialization: string; room: string; slot_minutes: number; initials: string }
type RawAppointment = { id: number; doctor_id: number; doctor_name: string; specialization: string; appointment_date: string; appointment_time: string; token_number: number; status: string; patient_name: string; source?: string }
type RawQueue = { queue: { id: number; token_number: number; appointment_time: string; status: string; patient_name: string }[] }
type AuthResult = { access_token: string; user: RawUser }

type CareStore = {
  user: User | null
  doctors: Doctor[]
  departments: { id: number; name: string }[]
  appointments: Appointment[]
  ready: boolean
  error: string
  signIn: (email: string, password: string) => Promise<void>
  register: (input: { name: string; email: string; password: string; phone: string }) => Promise<void>
  signOut: () => void
  book: (input: { patientId: string; patientName: string; doctorId: string; date: string; email?: string }) => Promise<Appointment>
  setStatus: (id: string, status: AppointmentStatus) => Promise<void>
  callNext: (doctorId: string, id: string) => Promise<void>
  reschedule: (id: string, date: string) => Promise<void>
  addDoctor: (input: { name: string; specialization: string; room: string; minutes: number; available: boolean; email: string; password: string; role: Exclude<Role, 'patient'> }) => Promise<void>
  clearError: () => void
}

const CareContext = createContext<CareStore | null>(null)
const SESSION_KEY = 'carequeue-session'

function normalizeAccount(account: RawUser): RawUser & { role: Role } {
  const role = account.role?.trim().toLowerCase()
  if (!['patient', 'doctor', 'receptionist', 'admin'].includes(role)) {
    throw new Error(`Your account has an unsupported role (${account.role || 'missing'}). Ask your clinic administrator to correct the account role.`)
  }
  return { ...account, role: role as Role }
}

const fromStatus = (status: string): AppointmentStatus => status === 'canceled' ? 'cancelled' : (status as AppointmentStatus)
function mapDoctor(d: RawDoctor): Doctor {
  return { id: String(d.id), name: d.name, specialization: d.specialization, room: d.room, minutes: d.slot_minutes, available: true, initials: d.initials }
}
function mapAppointment(a: RawAppointment, patientId = ''): Appointment {
  return { id: String(a.id), patientId, patientName: a.patient_name, doctorId: String(a.doctor_id), date: a.appointment_date, time: a.appointment_time, token: a.token_number, status: fromStatus(a.status) }
}

export function CareProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [rawUser, setRawUser] = useState<RawUser | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [departments, setDepartments] = useState<{ id: number; name: string }[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')

  const loadData = useCallback(async (accessToken: string, account: RawUser) => {
    account = normalizeAccount(account)
    const [rawDoctors, rawAppointments, rawDepartments] = await Promise.all([
      api<RawDoctor[]>('/api/doctors', { token: accessToken }),
      api<RawAppointment[]>(`/api/appointments/mine${account.role === 'patient' ? '' : `?day=${today}`}`, { token: accessToken }),
      account.role === 'admin' ? api<{ id: number; name: string }[]>('/api/departments') : Promise.resolve([]),
    ])
    const mappedDoctors = rawDoctors.map(mapDoctor)
    const linkedDoctor = mappedDoctors.find((d) => d.name.toLowerCase() === account.name.toLowerCase())
    const mappedUser: User = { id: String(account.id), name: account.name, email: account.email, role: account.role, doctorId: linkedDoctor?.id, department: linkedDoctor?.specialization }
    const privateAppointments = rawAppointments.map((a) => mapAppointment(a, account.role === 'patient' ? mappedUser.id : ''))
    let publicQueue: Appointment[] = []
    if (account.role === 'patient') {
      const active = rawAppointments.filter((a) => a.appointment_date >= today && ['waiting', 'serving'].includes(a.status))
      const subscriptions = [...new Set(active.map((a) => `${a.doctor_id}|${a.appointment_date}`))]
      const queues = await Promise.all(subscriptions.map(async (key) => {
        const [doctorId, day] = key.split('|')
        const queue = await api<RawQueue>(`/api/doctors/${doctorId}/queue?day=${day}`)
        return queue.queue.map((a) => mapAppointment({ ...a, doctor_id: Number(doctorId), doctor_name: '', specialization: '', appointment_date: day, source: 'public' }, '__public__'))
      }))
      publicQueue = queues.flat()
    }
    setRawUser(account)
    setUser(mappedUser)
    setDoctors(mappedDoctors)
    setDepartments(rawDepartments)
    setAppointments([...privateAppointments, ...publicQueue])
  }, [])

  const refreshRef = useRef<() => void>(() => {})
  const refresh = useCallback(async () => {
    if (token && rawUser) await loadData(token, rawUser)
  }, [token, rawUser, loadData])
  useEffect(() => { refreshRef.current = () => { void refresh().catch((e) => setError(e.message)) } }, [refresh])

  useEffect(() => {
    let cancelled = false
    const restore = async () => {
      const stored = localStorage.getItem(SESSION_KEY)
      if (!stored) { setReady(true); return }
      try {
        const saved = JSON.parse(stored) as { access_token: string }
        const account = await api<RawUser>('/api/auth/me', { token: saved.access_token })
        if (cancelled) return
        setToken(saved.access_token)
        await loadData(saved.access_token, account)
      } catch {
        localStorage.removeItem(SESSION_KEY)
        if (!cancelled) setError('Your session expired. Please sign in again.')
      } finally { if (!cancelled) setReady(true) }
    }
    void restore()
    return () => { cancelled = true }
  }, [loadData])

  const subscriptions = useMemo(() => {
    if (!user || !token) return ''
    if (user.role === 'doctor' && user.doctorId) return `${user.doctorId}|${today}`
    if (user.role === 'patient') return [...new Set(appointments.filter((a) => a.patientId === user.id && a.date >= today && ['waiting', 'serving'].includes(a.status)).map((a) => `${a.doctorId}|${a.date}`))].join(',')
    return doctors.map((d) => `${d.id}|${today}`).join(',')
  }, [user, token, appointments, doctors])
  useEffect(() => {
    if (!token || !subscriptions) return
    const cleanups = subscriptions.split(',').map((key) => {
      const [doctorId, day] = key.split('|')
      return connectQueue(doctorId, day, token, () => refreshRef.current())
    })
    return () => cleanups.forEach((close) => close())
  }, [token, subscriptions])

  const signIn = useCallback(async (email: string, password: string) => {
    setError('')
    const result = await api<AuthResult>('/api/auth/login', { method: 'POST', body: { email, password } })
    const account = normalizeAccount(result.user)
    localStorage.setItem(SESSION_KEY, JSON.stringify({ access_token: result.access_token }))
    setToken(result.access_token)
    await loadData(result.access_token, account)
  }, [loadData])

  const register = useCallback(async (input: { name: string; email: string; password: string; phone: string }) => {
    setError('')
    const result = await api<AuthResult>('/api/auth/register', { method: 'POST', body: input })
    localStorage.setItem(SESSION_KEY, JSON.stringify({ access_token: result.access_token }))
    setToken(result.access_token)
    await loadData(result.access_token, result.user)
  }, [loadData])

  const signOut = useCallback(() => {
    localStorage.removeItem(SESSION_KEY)
    setToken(null); setRawUser(null); setUser(null); setAppointments([]); setError('')
  }, [])

  const perform = useCallback(async (action: () => Promise<void>) => {
    setError('')
    try { await action(); await refresh() } catch (e) { setError(e instanceof Error ? e.message : 'Request failed'); throw e }
  }, [refresh])

  const book = useCallback(async (input: { patientId: string; patientName: string; doctorId: string; date: string; email?: string }) => {
    if (!token || !user) throw new Error('Please sign in again.')
    let result: RawAppointment
    if (user.role === 'receptionist' || user.role === 'admin') {
      result = await api<RawAppointment>('/api/receptionist/walk-ins', { token, method: 'POST', body: { patient_name: input.patientName, doctor_id: Number(input.doctorId), appointment_date: input.date, patient_email: input.email || null } })
    } else {
      result = await api<RawAppointment>('/api/appointments', { token, method: 'POST', body: { doctor_id: Number(input.doctorId), appointment_date: input.date } })
    }
    const appointment = mapAppointment(result, user.role === 'patient' ? user.id : '')
    await refresh()
    return appointment
  }, [token, user, refresh])

  const setStatus = useCallback(async (id: string, status: AppointmentStatus) => {
    if (!token) return
    const path = status === 'cancelled' ? `/api/appointments/${id}/cancel` : `/api/doctor/queue/${id}/${status === 'completed' ? 'complete' : 'skip'}`
    await perform(async () => { await api(path, { token, method: 'POST' }) })
  }, [token, perform])

  const callNext = useCallback(async (_doctorId: string, id: string) => {
    if (!token) return
    await perform(async () => { await api(`/api/doctor/queue/${id}/call`, { token, method: 'POST' }) })
  }, [token, perform])

  const reschedule = useCallback(async (id: string, date: string) => {
    if (!token) return
    await perform(async () => { await api(`/api/appointments/${id}/reschedule`, { token, method: 'POST', body: { appointment_date: date } }) })
  }, [token, perform])

  const addDoctor = useCallback(async (input: { name: string; specialization: string; room: string; minutes: number; available: boolean; email: string; password: string; role: Exclude<Role, 'patient'> }) => {
    if (!token) return
    const departmentId = departments.find((d) => d.name.toLowerCase() === input.specialization.toLowerCase())?.id
    await perform(async () => {
      await api('/api/admin/users', { token, method: 'POST', body: { name: input.name, email: input.email, password: input.password, role: input.role, department_id: input.role === 'doctor' ? departmentId : null, room: input.room, slot_minutes: input.minutes } })
    })
  }, [token, departments, perform])

  const value = useMemo(() => ({ user, doctors, departments, appointments, ready, error, signIn, register, signOut, book, setStatus, callNext, reschedule, addDoctor, clearError: () => setError('') }), [user, doctors, departments, appointments, ready, error, signIn, register, signOut, book, setStatus, callNext, reschedule, addDoctor])
  return <CareContext.Provider value={value}>{children}</CareContext.Provider>
}

export function useCare() {
  const ctx = useContext(CareContext)
  if (!ctx) throw new Error('useCare must be used inside CareProvider')
  return ctx
}
