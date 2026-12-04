import asyncio
import unittest
from datetime import time
from unittest.mock import patch

from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.main import cancel_appointment, seed_demo, walk_in
from app.models import Appointment, Department, Doctor, Patient, User
from app.schemas import WalkInIn
from app.config import clinic_today
from fastapi import HTTPException


class SelectedFixesTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        self.db = self.Session()
        self.addCleanup(self.engine.dispose)
        self.addCleanup(self.db.close)

        self.department = Department(name="Cardiology", description="Heart care")
        self.db.add(self.department)
        self.db.flush()

        self.doctor_user = User(name="Dr. One", email="one@example.com", role="doctor", password_hash="hash")
        self.other_doctor_user = User(name="Dr. Two", email="two@example.com", role="doctor", password_hash="hash")
        self.db.add_all([self.doctor_user, self.other_doctor_user])
        self.db.flush()
        self.doctor = Doctor(user_id=self.doctor_user.id, department_id=self.department.id, room="A-1")
        self.other_doctor = Doctor(user_id=self.other_doctor_user.id, department_id=self.department.id, room="A-2")
        self.db.add_all([self.doctor, self.other_doctor])
        self.db.flush()

        patient_user = User(name="Patient One", email="patient@example.com", role="patient", password_hash="hash")
        self.db.add(patient_user)
        self.db.flush()
        self.patient = Patient(user_id=patient_user.id, phone="")
        self.db.add(self.patient)
        self.db.flush()
        self.appointment = Appointment(
            patient_id=self.patient.id,
            doctor_id=self.doctor.id,
            appointment_date=clinic_today(),
            token_number=1,
            appointment_time=time(9),
            status="waiting",
        )
        self.db.add(self.appointment)
        self.db.commit()

    def test_demo_seed_does_not_create_admin(self):
        departments = [("Cardiology", "Heart care"), ("General medicine", "General care"),
                       ("Dermatology", "Skin care"), ("Pediatrics", "Child care")]
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        db = sessionmaker(bind=engine)()
        try:
            db.add_all(Department(name=name, description=description) for name, description in departments)
            db.commit()
            with patch("app.main.SessionLocal", sessionmaker(bind=engine)), patch("app.main.hash_password", return_value="hash"):
                seed_demo()
            self.assertEqual(db.scalar(select(User.id).where(User.role == "admin")), None)
            self.assertIsNotNone(db.scalar(select(User.id).where(User.email == "frontdesk@example.com")))
        finally:
            db.close()
            engine.dispose()

    def test_doctor_can_only_cancel_appointments_in_own_queue(self):
        async def no_broadcast(*_args):
            return None

        with patch("app.main.broadcast", no_broadcast):
            with self.assertRaises(HTTPException) as error:
                asyncio.run(cancel_appointment(self.appointment.id, self.other_doctor_user, self.db))
            self.assertEqual(error.exception.status_code, 403)
            self.assertEqual(self.appointment.status, "waiting")

            response = asyncio.run(cancel_appointment(self.appointment.id, self.doctor_user, self.db))
        self.assertEqual(response, {"ok": True})
        self.assertEqual(self.appointment.status, "canceled")

    def test_walk_in_without_email_creates_patient_and_appointment(self):
        receptionist = User(name="Front Desk", email="desk@example.com", role="receptionist", password_hash="hash")

        async def no_broadcast(*_args):
            return None

        data = WalkInIn(
            doctor_id=self.other_doctor.id,
            appointment_date=clinic_today(),
            patient_name="Walk In Patient",
            patient_email=None,
        )
        with patch("app.main.broadcast", no_broadcast), patch("app.main.hash_password", return_value="hash"):
            response = asyncio.run(walk_in(data, receptionist, self.db))

        created = self.db.get(Appointment, response["id"])
        self.assertEqual(created.source, "walk-in")
        self.assertEqual(created.patient.user.role, "patient")
        self.assertFalse(created.patient.user.active)
        self.assertTrue(created.patient.user.email.startswith("walkin-"))
        self.assertTrue(created.patient.user.email.endswith("@local.invalid"))


if __name__ == "__main__":
    unittest.main()
