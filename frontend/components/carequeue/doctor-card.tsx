import { CalendarPlus, Clock, DoorOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Doctor } from '@/lib/care-data'
import { cn } from '@/lib/utils'
import { Avatar, Card } from './primitives'

export function DoctorCard({ doctor, onBook }: { doctor: Doctor; onBook?: (doctor: Doctor) => void }) {
  return (
    <Card className="flex flex-col gap-5 p-5 transition-shadow hover:shadow-md">
      <div className="flex items-start gap-3">
        <Avatar initials={doctor.initials} className="size-12 text-base" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="truncate font-semibold">{doctor.name}</h3>
          <p className="text-sm text-muted-foreground">{doctor.specialization}</p>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full px-2.5 py-1 text-xs font-medium',
            doctor.available ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground',
          )}
        >
          {doctor.available ? 'Available' : 'Away'}
        </span>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="size-4" aria-hidden />
          {doctor.minutes} min visit
        </span>
        <span className="inline-flex items-center gap-1.5">
          <DoorOpen className="size-4" aria-hidden />
          Room {doctor.room}
        </span>
      </div>
      {onBook && (
        <Button
          onClick={() => onBook(doctor)}
          disabled={!doctor.available}
          variant={doctor.available ? 'default' : 'outline'}
          className="h-10 rounded-xl"
        >
          <CalendarPlus />
          {doctor.available ? 'Book appointment' : 'Not taking bookings'}
        </Button>
      )}
    </Card>
  )
}
