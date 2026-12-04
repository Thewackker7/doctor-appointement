export type Role = 'patient' | 'doctor' | 'receptionist' | 'admin'
export type AppointmentStatus = 'waiting' | 'serving' | 'completed' | 'skipped' | 'cancelled' | 'rescheduled'

export type User = {
  id: string
  name: string
  email: string
  role: Role
  phone?: string
  doctorId?: string
  department?: string
}

export type Doctor = {
  id: string
  name: string
  specialization: string
  room: string
  minutes: number
  available: boolean
  initials: string
}

export type Appointment = {
  id: string
  patientId: string
  patientName: string
  doctorId: string
  date: string
  time: string
  token: number
  status: AppointmentStatus
}

const localDate = new Date()
export const today = `${localDate.getFullYear()}-${String(localDate.getMonth() + 1).padStart(2, '0')}-${String(localDate.getDate()).padStart(2, '0')}`

export const roleLabels: Record<Role, string> = {
  patient: 'Patient',
  doctor: 'Doctor',
  receptionist: 'Front desk',
  admin: 'Administrator',
}

export const demoAccounts: (User & { password: string })[] = [
  { id: '1', name: 'Maya Sharma', email: 'maya@example.com', password: 'CareQueue123!', role: 'patient' },
  { id: '2', name: 'Dr. Emily Chen', email: 'dr.chen@example.com', password: 'CareQueue123!', role: 'doctor', doctorId: '1' },
  { id: '3', name: 'Avery Brooks', email: 'frontdesk@example.com', password: 'CareQueue123!', role: 'receptionist' },
  { id: '4', name: 'Hospital Admin', email: 'admin@example.com', password: 'CareQueue123!', role: 'admin' },
]

export function formatDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

export function formatTime(time: string) {
  const [h, m] = time.split(':').map(Number)
  const d = new Date()
  d.setHours(h, m)
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}
