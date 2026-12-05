from contextlib import asynccontextmanager
from datetime import date, datetime
import secrets
from fastapi import Depends, FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import text
from .config import clinic_today, settings
from .database import Base, SessionLocal, engine, get_db
from .models import Appointment, Department, Doctor, Patient, User
from .schemas import AppointmentIn, FirebaseExchangeIn, LoginIn, RegisterIn, RescheduleIn, StaffIn, WalkInIn
from .security import create_token, current_user, decode_token, hash_password, require_roles, verify_password
from .services import appointment_payload, doctor_for_user, enqueue, queue_payload
from .realtime import hub


def ensure_departments():
    db = SessionLocal()
    try:
        names = [("Cardiology", "Heart and vascular care"), ("General medicine", "Everyday health and wellness"),
                 ("Dermatology", "Skin, hair and nail health"), ("Pediatrics", "Care for children and teens")]
        for name, description in names:
            if not db.scalar(select(Department.id).where(Department.name == name)):
                db.add(Department(name=name, description=description))
        db.commit()
    finally:
        db.close()


def seed_demo():
    db = SessionLocal()
    try:
        if db.scalar(select(User.id).limit(1)):
            return
        departments = db.scalars(select(Department)).all()
        db.flush()
        accounts = [
            ("Maya Sharma", "maya@example.com", "patient", "Cardiology", "", ""),
            ("Dr. Emily Chen", "dr.chen@example.com", "doctor", "Cardiology", "B-204", "MD, FACC"),
            ("Dr. Raj Patel", "dr.patel@example.com", "doctor", "General medicine", "A-108", "MD, Primary care"),
            ("Avery Brooks", "frontdesk@example.com", "receptionist", None, "", ""),
        ]
        for name, email, role, dept, room, _credential in accounts:
            user = User(name=name, email=email, role=role, password_hash=hash_password("CareQueue123!"))
            db.add(user)
            db.flush()
            if role == "patient":
                db.add(Patient(user_id=user.id, phone="+1 555 010 2020"))
            if role == "doctor":
                department = next(item for item in departments if item.name == dept)
                db.add(Doctor(user_id=user.id, department_id=department.id, room=room))
        db.commit()
    finally:
        db.close()


def provision_initial_admin():
    if not settings.admin_email or not settings.admin_password:
        return
    db = SessionLocal()
    try:
        email = settings.admin_email.lower()
        if not db.scalar(select(User.id).where(User.email == email)):
            db.add(User(name="CareQueue Administrator", email=email, role="admin", password_hash=hash_password(settings.admin_password)))
            db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    with engine.begin() as connection:
        columns = {row["name"] for row in connection.execute(text("PRAGMA table_info(users)"))} if settings.database_url.startswith("sqlite") else set()
        if settings.database_url.startswith("sqlite") and "firebase_uid" not in columns:
            connection.execute(text("ALTER TABLE users ADD COLUMN firebase_uid VARCHAR(128)"))
            connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_firebase_uid ON users (firebase_uid)"))
        elif not settings.database_url.startswith("sqlite"):
            connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS firebase_uid VARCHAR(128)"))
            connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_firebase_uid ON users (firebase_uid)"))
    ensure_departments()
    if settings.demo_mode:
        seed_demo()
    else:
        provision_initial_admin()
    yield


app = FastAPI(title="CareQueue API", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=settings.origins, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])


def get_patient(db: Session, user: User) -> Patient:
    patient = db.scalar(select(Patient).where(Patient.user_id == user.id))
    if not patient:
        raise HTTPException(400, "Patient profile is missing")
    return patient


async def broadcast(doctor_id: int, day: date):
    db = SessionLocal()
    try:
        await hub.publish(doctor_id, day.isoformat(), {"type": "queue_update", "date": day.isoformat(), "queue": queue_payload(db, doctor_id, day)})
    finally:
        db.close()


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "CareQueue API"}


@app.post("/api/auth/register")
def register(data: RegisterIn, db: Session = Depends(get_db)):
    if settings.firebase_project_id:
        raise HTTPException(410, "Use Firebase Authentication to create an account")
    email = data.email.lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists")
    user = User(name=data.name.strip(), email=email, role="patient", password_hash=hash_password(data.password))
    db.add(user)
    db.flush()
    db.add(Patient(user_id=user.id, phone=data.phone.strip()))
    db.commit()
    db.refresh(user)
    return {"access_token": create_token(user), "token_type": "bearer", "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role}}


@app.post("/api/auth/login")
def login(data: LoginIn, db: Session = Depends(get_db)):
    if settings.firebase_project_id:
        raise HTTPException(410, "Use Firebase Authentication to sign in")
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(401, "Email or password is incorrect")
    if not user.active:
        raise HTTPException(403, "This account is inactive")
    return {"access_token": create_token(user), "token_type": "bearer", "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role}}


@app.post("/api/auth/firebase")
def firebase_login(data: FirebaseExchangeIn, db: Session = Depends(get_db)):
    from .firebase_auth import verify_firebase_id_token
    claims = verify_firebase_id_token(data.id_token)
    email = str(claims.get("email", "")).strip().lower()
    uid = str(claims.get("uid", ""))
    if not email or not uid or claims.get("email_verified") is not True:
        raise HTTPException(403, "Verify your email address before continuing")
    user = db.scalar(select(User).where(User.firebase_uid == uid))
    if not user:
        user = db.scalar(select(User).where(User.email == email))
        if user and user.role != "patient":
            # Staff accounts may only be linked to an already verified Firebase identity.
            user.firebase_uid = uid
        elif not user:
            user = User(name=data.name.strip() or email.split("@", 1)[0], email=email, role="patient", password_hash=hash_password(secrets.token_urlsafe(32)), firebase_uid=uid)
            db.add(user)
            db.flush()
            db.add(Patient(user_id=user.id, phone=data.phone.strip()))
        else:
            user.firebase_uid = uid
    elif user.email.lower() != email:
        raise HTTPException(403, "This Firebase account does not match its CareQueue profile")
    if not user.active:
        raise HTTPException(403, "This account is inactive")
    db.commit()
    db.refresh(user)
    return {"access_token": create_token(user), "token_type": "bearer", "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role}}


@app.get("/api/auth/me")
def me(user: User = Depends(current_user)):
    return {"id": user.id, "name": user.name, "email": user.email, "role": user.role}


@app.get("/api/doctors")
def doctors(db: Session = Depends(get_db)):
    rows = db.scalars(select(Doctor).options(joinedload(Doctor.user), joinedload(Doctor.department)).where(Doctor.available.is_(True)).order_by(Doctor.id)).unique().all()
    return [{"id": d.id, "name": d.user.name, "specialization": d.department.name, "room": d.room,
             "slot_minutes": d.slot_minutes, "initials": "".join(w[0] for w in d.user.name.replace("Dr. ", "").split()[:2])} for d in rows]


@app.get("/api/departments")
def departments(db: Session = Depends(get_db)):
    return [{"id": row.id, "name": row.name, "description": row.description} for row in db.scalars(select(Department).order_by(Department.name)).all()]


@app.post("/api/admin/users")
def create_staff(data: StaffIn, user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    role = data.role.lower()
    if role not in ("doctor", "receptionist", "admin"):
        raise HTTPException(400, "Staff role must be doctor, receptionist, or admin")
    email = data.email.lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists")
    department = db.get(Department, data.department_id) if data.department_id else None
    if role == "doctor" and not department:
        raise HTTPException(400, "Choose a valid department for this doctor")
    firebase_uid = None
    if settings.firebase_project_id:
        from .firebase_auth import create_firebase_user, delete_firebase_user
        firebase_user = create_firebase_user(email, data.password, data.name.strip())
        firebase_uid = firebase_user.uid
    member = User(name=data.name.strip(), email=email, role=role, password_hash=hash_password(data.password), firebase_uid=firebase_uid)
    db.add(member)
    db.flush()
    if role == "doctor":
        db.add(Doctor(user_id=member.id, department_id=department.id, room=data.room, slot_minutes=data.slot_minutes))
    try:
        db.commit()
    except Exception:
        db.rollback()
        if firebase_uid:
            delete_firebase_user(firebase_uid)
        raise
    return {"id": member.id, "name": member.name, "email": member.email, "role": member.role}


@app.get("/api/doctors/{doctor_id}/queue")
def public_queue(doctor_id: int, day: date | None = None, db: Session = Depends(get_db)):
    try:
        return queue_payload(db, doctor_id, day or clinic_today(), private=False)
    except ValueError as exc:
        raise HTTPException(404, str(exc)) from exc


@app.get("/api/appointments/mine")
def my_appointments(day: date | None = None, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.role == "patient":
        patient = get_patient(db, user)
        rows = db.scalars(select(Appointment).where(Appointment.patient_id == patient.id).order_by(Appointment.appointment_date.desc(), Appointment.token_number)).all()
        return [appointment_payload(db, a) for a in rows]
    if user.role in ("doctor", "receptionist", "admin"):
        target_day = day or clinic_today()
        q = select(Appointment).where(Appointment.appointment_date == target_day)
        if user.role == "doctor":
            doctor = doctor_for_user(db, user)
            q = q.where(Appointment.doctor_id == doctor.id, Appointment.appointment_date == target_day)
        else:
            q = q.where(Appointment.appointment_date == target_day)
        rows = db.scalars(q.order_by(Appointment.doctor_id, Appointment.token_number)).all()
        return [appointment_payload(db, a) for a in rows]
    raise HTTPException(403, "Role is not supported")


@app.post("/api/appointments")
async def book_appointment(data: AppointmentIn, user: User = Depends(require_roles("patient")), db: Session = Depends(get_db)):
    try:
        appt = enqueue(db, data.doctor_id, data.appointment_date, get_patient(db, user).id, data.note)
        db.commit()
        db.refresh(appt)
    except (ValueError, IntegrityError) as exc:
        db.rollback()
        raise HTTPException(409 if isinstance(exc, IntegrityError) else 400, "That booking could not be completed. Please try again." if isinstance(exc, IntegrityError) else str(exc)) from exc
    await broadcast(appt.doctor_id, appt.appointment_date)
    return appointment_payload(db, appt)


@app.post("/api/appointments/{appointment_id}/cancel")
async def cancel_appointment(appointment_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    appt = db.get(Appointment, appointment_id)
    if not appt:
        raise HTTPException(404, "Appointment not found")
    if user.role == "patient" and appt.patient_id != get_patient(db, user).id:
        raise HTTPException(403, "This appointment belongs to another patient")
    if user.role == "doctor":
        doctor = doctor_for_user(db, user)
        if not doctor or appt.doctor_id != doctor.id:
            raise HTTPException(403, "This appointment belongs to another doctor's queue")
    if user.role not in ("patient", "doctor", "receptionist", "admin"):
        raise HTTPException(403, "Not allowed")
    if appt.status in ("completed", "canceled", "skipped"):
        raise HTTPException(409, "This appointment can no longer be canceled")
    doctor_id, day = appt.doctor_id, appt.appointment_date
    appt.status = "canceled"
    db.commit()
    await broadcast(doctor_id, day)
    return {"ok": True}


@app.post("/api/doctor/queue/{appointment_id}/{action}")
async def doctor_action(appointment_id: int, action: str, user: User = Depends(require_roles("doctor", "admin")), db: Session = Depends(get_db)):
    appt = db.get(Appointment, appointment_id)
    if not appt:
        raise HTTPException(404, "Appointment not found")
    if user.role == "doctor":
        doctor = doctor_for_user(db, user)
        if not doctor or appt.doctor_id != doctor.id:
            raise HTTPException(403, "This appointment belongs to another doctor's queue")
    if action == "call":
        if appt.status != "waiting":
            raise HTTPException(409, "Only a waiting patient can be called")
        current = db.scalar(select(Appointment).where(Appointment.doctor_id == appt.doctor_id, Appointment.appointment_date == appt.appointment_date, Appointment.status == "serving"))
        if current:
            current.status = "waiting"
        appt.status = "serving"
    elif action in ("complete", "skip"):
        expected = "serving" if action == "complete" else "waiting"
        if appt.status != expected:
            raise HTTPException(409, f"Only a {expected} patient can be {action}ped")
        appt.status = "completed" if action == "complete" else "skipped"
    else:
        raise HTTPException(404, "Unknown queue action")
    doctor_id, day = appt.doctor_id, appt.appointment_date
    db.commit()
    await broadcast(doctor_id, day)
    return appointment_payload(db, appt)


@app.post("/api/receptionist/walk-ins")
async def walk_in(data: WalkInIn, user: User = Depends(require_roles("receptionist", "admin")), db: Session = Depends(get_db)):
    patient = None
    if data.patient_email:
        existing = db.scalar(select(User).where(User.email == data.patient_email.lower()))
        if existing:
            patient = db.scalar(select(Patient).where(Patient.user_id == existing.id))
            if patient is None:
                raise HTTPException(409, "That email is already assigned to a non-patient account")
    if patient is None:
        email = (data.patient_email or f"walkin-{datetime.now().timestamp()}@local.invalid").lower()
        existing = db.scalar(select(User).where(User.email == email))
        if existing:
            patient = db.scalar(select(Patient).where(Patient.user_id == existing.id))
            if patient is None:
                raise HTTPException(409, "That email is already assigned to a non-patient account")
        else:
            new_user = User(name=data.patient_name.strip(), email=email, password_hash=hash_password("WalkInTemp123!"), role="patient", active=False)
            db.add(new_user)
            db.flush()
            patient = Patient(user_id=new_user.id, phone=data.phone.strip())
            db.add(patient)
            db.flush()
    try:
        appt = enqueue(db, data.doctor_id, data.appointment_date, patient.id, data.note, "walk-in")
        db.commit()
        db.refresh(appt)
    except (ValueError, IntegrityError) as exc:
        db.rollback()
        raise HTTPException(400, str(exc)) from exc
    await broadcast(appt.doctor_id, appt.appointment_date)
    return appointment_payload(db, appt)


@app.post("/api/appointments/{appointment_id}/reschedule")
async def reschedule(appointment_id: int, data: RescheduleIn, user: User = Depends(require_roles("receptionist", "admin")), db: Session = Depends(get_db)):
    original = db.get(Appointment, appointment_id)
    if not original:
        raise HTTPException(404, "Appointment not found")
    if original.status not in ("waiting", "serving"):
        raise HTTPException(409, "This appointment cannot be rescheduled")
    old_doctor, old_day, patient_id, note, source = original.doctor_id, original.appointment_date, original.patient_id, original.note, original.source
    original.status = "rescheduled"
    try:
        appt = enqueue(db, data.doctor_id or old_doctor, data.appointment_date, patient_id, note, source)
        db.commit()
        db.refresh(appt)
    except (ValueError, IntegrityError) as exc:
        db.rollback()
        raise HTTPException(400, str(exc)) from exc
    await broadcast(old_doctor, old_day)
    await broadcast(appt.doctor_id, appt.appointment_date)
    return appointment_payload(db, appt)


@app.websocket("/ws/queue/{doctor_id}")
async def queue_socket(socket: WebSocket, doctor_id: int, token: str, day: date | None = None):
    day = day or clinic_today()
    db = SessionLocal()
    try:
        payload = decode_token(token)
        user = db.get(User, int(payload["sub"]))
        doctor = db.get(Doctor, doctor_id)
        if not user or not user.active or not doctor:
            await socket.close(code=4403)
            return
        # Patients may watch their booked doctor. Staff may watch all queues; a doctor only their own.
        if user.role == "doctor" and doctor.user_id != user.id:
            await socket.close(code=4403)
            return
        if user.role == "patient":
            patient = db.scalar(select(Patient).where(Patient.user_id == user.id))
            booked = db.scalar(select(Appointment.id).where(Appointment.patient_id == patient.id, Appointment.doctor_id == doctor_id)) if patient else None
            if not booked:
                await socket.close(code=4403)
                return
        await hub.connect(doctor_id, day.isoformat(), socket)
        while True:
            await socket.receive_text()
    except WebSocketDisconnect:
        hub.disconnect(doctor_id, day.isoformat(), socket)
    except Exception:
        hub.disconnect(doctor_id, day.isoformat(), socket)
    finally:
        db.close()
