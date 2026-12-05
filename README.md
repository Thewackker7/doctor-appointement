# CareQueue — Live Doctor Appointment & Token Management

CareQueue is a full-stack, real-time clinic queue app built with React, Tailwind CSS, FastAPI, SQLAlchemy, PostgreSQL, JWT, and WebSockets. It supports patient self-booking, doctor queue actions, and receptionist walk-ins. The local demo defaults to SQLite so it runs without a hosted database; set `DATABASE_URL` to Supabase PostgreSQL for deployment.

## Project architecture

```
backend/
  app/                 FastAPI app, models, schemas, auth, queue service, WebSockets
  requirements.txt
frontend/
  app/                 Next.js app entry point and theme
  components/carequeue/ Role-based dashboards and UI components
  lib/                 Backend API client, session/queue store, and types
  package.json
render.yaml            Render backend blueprint
```

## Run locally

1. Python 3.11+ and Node 20+ are recommended.
2. Start the API:

   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   Copy-Item .env.example .env
   uvicorn app.main:app --reload
   ```

3. In another terminal, start the UI:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

The frontend reads `NEXT_PUBLIC_API_URL` from `.env.local` (copy `.env.example` if needed). The API defaults to `http://127.0.0.1:8081` on this workstation; interactive API docs are at `http://127.0.0.1:8081/docs`.

### Firebase Authentication

The sign-in and registration screen supports Google and email/password through Firebase Authentication. Email/password registration sends a verification link; the sign-in screen also offers password reset. The FastAPI API verifies Firebase ID tokens with Firebase Admin, maps verified email addresses to existing CareQueue users while preserving their roles, and issues the CareQueue API token used by appointments and queues. A new Firebase user is created as a patient. Protected dashboards and API role checks remain in CareQueue.

Enable **Email/Password** and **Google** providers in Firebase Authentication, and add the production frontend domain to Firebase's authorized domains. The frontend uses these build-time variables:

- `NEXT_PUBLIC_API_URL`
- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`

On Render, set `FIREBASE_PROJECT_ID` and `FIREBASE_SERVICE_ACCOUNT_JSON` (the complete private service-account JSON). Never put the service-account JSON in a frontend variable, `.env.example`, or source control. The backend adds a Firebase identity column at startup for existing SQLite/PostgreSQL databases; the Supabase production database also has the nullable `users.firebase_uid` column and unique index. When Firebase is configured, staff created in **Care team** are also created in Firebase. Existing users are linked by verified email without creating a duplicate user row.

Set Vercel's `NEXT_PUBLIC_API_URL` to the Render API origin. Set Render's `FRONTEND_ORIGINS` to the exact Vercel site origin. Vercel embeds `NEXT_PUBLIC_*` values during build, so redeploy the frontend after changing them. If frontend Firebase settings are blank, local demo mode retains its existing email/password path; that fallback is not the production identity provider.

### Demo sign-ins

The `.env.example` opts into `DEMO_MODE=true` for a local seed database. The API seeds these accounts on an empty local database only when demo mode is enabled. Demo mode is off by default and must stay off for a public deployment.

| Role | Email | Password |
| --- | --- | --- |
| Patient | `maya@example.com` | `CareQueue123!` |
| Doctor | `dr.chen@example.com` | `CareQueue123!` |
| Doctor | `dr.patel@example.com` | `CareQueue123!` |
| Receptionist | `frontdesk@example.com` | `CareQueue123!` |

Demo mode does not create an administrator account. For a real installation, keep `DEMO_MODE` unset or `false` and configure a unique `ADMIN_EMAIL` and strong `ADMIN_PASSWORD` to provision the first administrator. Patients can also register from the sign-in screen. The date picker supports today and future dates.

## Database and queue safety

The schema creates `users`, `patients`, `doctors`, `departments`, `appointments`, and `token_counters`. Each doctor/date has its own counter. Booking runs in a transaction, locks the counter row on PostgreSQL, increments it, then inserts the appointment. A uniqueness constraint on `(doctor_id, appointment_date, token_number)` provides a second guard against duplicates. Queue order is stable by token number, and canceled appointments remain in history.

SQLite is used only as the zero-setup development default and does not provide PostgreSQL's row-level lock guarantees. Use Supabase PostgreSQL to validate concurrent booking behavior in a deployment environment. For multi-instance WebSocket fan-out, add a Redis pub/sub adapter; the included in-memory manager broadcasts to all API workers in a single process.

## Deploy

### Supabase

Create a project and copy its connection string. Use the SQLAlchemy-compatible URI, typically `postgresql+psycopg://...`; URL-encode special characters in the password. Restrict database network access and keep the URI private.

### Render

Create a Web Service from the repository root using `render.yaml`, or configure:

- Root directory: `backend`
- Build: `pip install -r requirements.txt`
- Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Environment: `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_ORIGINS`, `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (and keep `DEMO_MODE` unset or `false`)

Use a long random `JWT_SECRET`, the Supabase URI for `DATABASE_URL`, and the deployed Vercel origin for `FRONTEND_ORIGINS`. Set `CLINIC_TIMEZONE` to the clinic's IANA time zone (the default is `Asia/Kolkata`). Set `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` once to provision the first administrator, then sign in and add doctors/receptionists from **Doctors**. The in-memory WebSocket broadcast is single-instance; enable Redis pub/sub if scaling the API horizontally.

### Vercel

Import the repository, set the project root to `frontend`, and add `NEXT_PUBLIC_API_URL` as the Render API origin (without a trailing slash), plus the four `NEXT_PUBLIC_FIREBASE_*` values for the Firebase web app. Next.js is detected and configured automatically. Set `FRONTEND_ORIGINS` on Render to the Vercel origin so browser requests are allowed.

## Security and operating notes

- Passwords use bcrypt hashing; sessions use signed JWTs with role checks.
- Patient queue responses expose only initials, token, appointment time, and status. Patient email and phone are returned only to the authenticated patient, assigned doctor, or receptionist/admin.
- Keep secrets in the hosting provider's secret manager; do not commit `.env` files.
- Use HTTPS in production. Configure backups, database migrations, rate limits, and monitoring before real patient use.
- CORS is restricted to configured frontend origins. WebSockets authenticate with the bearer token query parameter and authorize access to that user's queue.

## API outline

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/doctors`, `GET /api/doctors/{id}/queue?day=YYYY-MM-DD`, `GET /api/departments`
- `POST /api/appointments`, `GET /api/appointments/mine`, `POST /api/appointments/{id}/cancel`
- `POST /api/receptionist/walk-ins`, `POST /api/appointments/{id}/reschedule`
- `POST /api/doctor/queue/{id}/{action}` where action is `call`, `complete`, or `skip`
- `POST /api/admin/users` to provision staff (admin only)
- `WS /ws/queue/{doctor_id}?token=...`

Queue mutation events are broadcast after each committed change. Clients reconnect automatically with bounded exponential backoff and refresh the affected queue on reconnect.
