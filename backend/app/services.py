from datetime import date, time, datetime, timedelta
from sqlalchemy import select, func
from sqlalchemy.orm import Session, joinedload
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from .database import engine
from .config import clinic_today
from .models import Appointment, Doctor, Patient, TokenCounter, User


def enqueue(db: Session, doctor_id: int, appointment_date: date, patient_id: int, note: str = "", source: str = "online") -> Appointment:
    """Allocate a daily doctor token while holding that day's counter lock on PostgreSQL."""
    if appointment_date < clinic_today():
        raise ValueError("Appointments must be for today or a future date")
    doctor = db.get(Doctor, doctor_id)
    if not doctor or not doctor.available:
        raise ValueError("This doctor is not currently available")
    # Ensure the counter exists atomically; concurrent first bookings can then serialize on its row lock.
    values = {"doctor_id": doctor_id, "appointment_date": appointment_date, "last_token": 0}
    if engine.dialect.name == "postgresql":
        db.execute(pg_insert(TokenCounter).values(**values).on_conflict_do_nothing(index_elements=["doctor_id", "appointment_date"]))
    elif engine.dialect.name == "sqlite":
        db.execute(sqlite_insert(TokenCounter).values(**values).on_conflict_do_nothing(index_elements=["doctor_id", "appointment_date"]))
    else:
        counter = db.scalar(select(TokenCounter).where(TokenCounter.doctor_id == doctor_id, TokenCounter.appointment_date == appointment_date))
        if counter is None:
            db.add(TokenCounter(**values))
            db.flush()
    counter = db.scalar(select(TokenCounter).where(TokenCounter.doctor_id == doctor_id, TokenCounter.appointment_date == appointment_date).with_for_update())
    counter.last_token += 1
    token_number = counter.last_token
    slot = datetime.combine(appointment_date, time(9, 0)) + timedelta(minutes=(token_number - 1) * doctor.slot_minutes)
    appt = Appointment(patient_id=patient_id, doctor_id=doctor_id, appointment_date=appointment_date,
                       token_number=token_number, appointment_time=slot.time(), status="waiting", note=note, source=source)
    db.add(appt)
    db.flush()
    return appt


def queue_payload(db: Session, doctor_id: int, appointment_date: date, private: bool = False) -> dict:
    doctor = db.scalar(select(Doctor).options(joinedload(Doctor.user), joinedload(Doctor.department)).where(Doctor.id == doctor_id))
    if not doctor:
        raise ValueError("Doctor not found")
    rows = db.scalars(select(Appointment).options(joinedload(Appointment.patient).joinedload(Patient.user))
                       .where(Appointment.doctor_id == doctor_id, Appointment.appointment_date == appointment_date)
                       .order_by(Appointment.token_number)).unique().all()
    serving = next((row for row in rows if row.status == "serving"), None)
    queue = []
    for row in rows:
        name = row.patient.user.name if row.patient and row.patient.user else "Patient"
        record = {"id": row.id, "token_number": row.token_number, "appointment_time": row.appointment_time.strftime("%H:%M"),
                  "status": row.status, "patient_name": name if private else _initials(name)}
        if private:
            record["patient_email"] = row.patient.user.email if row.patient and row.patient.user else ""
            record["phone"] = row.patient.phone if row.patient else ""
            record["note"] = row.note
            record["source"] = row.source
        queue.append(record)
    return {"doctor_id": doctor.id, "doctor_name": doctor.user.name, "specialization": doctor.department.name,
            "date": appointment_date.isoformat(), "room": doctor.room, "slot_minutes": doctor.slot_minutes,
            "serving_token": serving.token_number if serving else None,
            "waiting_count": sum(r.status == "waiting" for r in rows), "completed_count": sum(r.status == "completed" for r in rows),
            "queue": queue}


def _initials(name: str) -> str:
    words = name.strip().split()
    if not words:
        return "P."
    return " ".join(f"{word[0].upper()}." for word in words[:2])


def appointment_payload(db: Session, appt: Appointment) -> dict:
    doctor = db.scalar(select(Doctor).options(joinedload(Doctor.user), joinedload(Doctor.department)).where(Doctor.id == appt.doctor_id))
    rows = db.scalars(select(Appointment).where(Appointment.doctor_id == appt.doctor_id,
        Appointment.appointment_date == appt.appointment_date, Appointment.status == "waiting").order_by(Appointment.token_number)).all()
    ahead = sum(row.token_number < appt.token_number for row in rows)
    serving = db.scalar(select(Appointment.token_number).where(Appointment.doctor_id == appt.doctor_id,
        Appointment.appointment_date == appt.appointment_date, Appointment.status == "serving"))
    patient = db.get(Patient, appt.patient_id)
    return {"id": appt.id, "doctor_id": appt.doctor_id, "doctor_name": doctor.user.name,
        "specialization": doctor.department.name, "appointment_date": appt.appointment_date.isoformat(),
        "appointment_time": appt.appointment_time.strftime("%H:%M"), "token_number": appt.token_number,
        "status": appt.status, "patients_ahead": ahead if appt.status == "waiting" else 0,
        "estimated_wait_minutes": ahead * doctor.slot_minutes,
        "serving_token": serving, "patient_name": patient.user.name if patient and patient.user else "Patient",
        "source": appt.source}


def doctor_for_user(db: Session, user: User) -> Doctor | None:
    return db.scalar(select(Doctor).where(Doctor.user_id == user.id))
