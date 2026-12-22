# Smart Learning Platform

A multi-tenant, Arabic-first (RTL) Educational SaaS platform. Independent
teachers, private tutoring centers, and schools each get an isolated
**tenant** with their own admins, teachers, students, courses, question
banks, exams, and results.

> **Status:** early foundation. Identity, tenancy, and the first slice of the
> academic domain are built and tested. See [`PROJECT_MEMORY.md`](./PROJECT_MEMORY.md)
> for exactly what's done, what's pending, and why decisions were made the
> way they were — read that file first, every session.

## Stack

| Layer      | Choice                                                                 |
|------------|-------------------------------------------------------------------------|
| Backend    | Python, Django 5, Django REST Framework, PostgreSQL (modular monolith)  |
| Frontend   | Next.js (App Router), React, TypeScript, Tailwind CSS                   |
| Auth       | JWT (SimpleJWT) — access token in memory, refresh token in an `httpOnly` cookie |
| State      | TanStack Query (server state) + Zustand (client/auth state)             |
| Forms      | React Hook Form + Zod                                                   |
| Infra      | Docker Compose (Postgres + backend + frontend) for local dev            |

Full rationale for every one of these choices is in
[`ARCHITECTURE.md`](./ARCHITECTURE.md) and [`SECURITY.md`](./SECURITY.md).

## Project layout

```
smart-learning-platform/
├── backend/            Django project (apps/, config/, tests/)
├── frontend/            Next.js app (app/, components/, lib/)
├── docker-compose.yml
├── PROJECT_MEMORY.md    Read this first — vision, decisions, progress, next steps
├── ARCHITECTURE.md      System, database, tenant, API, frontend architecture
├── SECURITY.md          Threat model + current mitigation status per threat
└── API.md               Endpoint reference (grows as the API grows)
```

## Running locally

### Option A — Docker Compose (recommended)

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
docker compose up --build
```

- Backend API: http://localhost:8000/api/v1/
- Django admin: http://localhost:8000/admin/
- Frontend: http://localhost:3000

### Option B — run each side manually

**Backend**

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements/dev.txt
cp .env.example .env               # then point DB_HOST etc. at your local Postgres
python manage.py migrate
python manage.py runserver
```

**Run the test suite** (this is what proves tenant isolation actually holds —
see `tests/test_tenant_isolation.py`):

```bash
pytest
```

**Frontend**

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

> The layout loads two Arabic Google Fonts via `next/font/google`, which
> fetches them at build time — this needs normal outbound internet access
> to `fonts.googleapis.com`/`fonts.gstatic.com` (true of any
> `next/font/google` usage, not specific to this project). If you're
> building behind a restrictive proxy/firewall that blocks it, either
> allow those two hosts or switch `app/layout.tsx` to `next/font/local`
> with self-hosted font files.

## First run: creating your first tenant

There's no seed data — the platform is self-serve by design (point 89/90 of
the product spec: a new customer should be able to sign up without a
developer). Create the first tenant + owner account via:

```
POST /api/v1/auth/signup/
{
  "tenant_name": "Future Center",
  "owner_email": "owner@example.com",
  "owner_password": "a-strong-password"
}
```

This returns an access token immediately and sets the refresh cookie — log
in at `/login` on the frontend with the same credentials, or use the
response directly against the API.

### Optional: demo seed data (local / disposable demo DB only)

For sales demos and QA there are three seed commands —
`seed_demo_school` (the rich «مدارس النور الأهلية» tenant),
`seed_demo_data`, and `reset_and_seed` (two schools plus a platform
admin). They create login-capable accounts, so treat them as privileged
provisioning:

- **Never run them against a production database with real schools.**
  With `DEBUG=False` they refuse to run unless BOTH opt-ins are present:
  the `--allow-demo-seed` flag and the environment variable
  `SMART_ALLOW_DEMO_SEED=I_UNDERSTAND_THIS_CREATES_DEMO_ACCOUNTS` (destructive
  `--wipe`/`--force`/`--refresh` variants also need `--confirm`). Unset
  the variable again immediately after seeding.
- There are **no fixed demo passwords** in the code or docs. Each created
  account gets a unique random password, printed exactly once in the
  command output (`SEED_CREDENTIAL ...` lines) after the seed commits —
  capture them into a password manager and treat the terminal/log output
  as sensitive. Alternatively set `SMART_DEMO_SEED_<ROLE>_PASSWORD`
  (roles: `PLATFORM_ADMIN`, `OWNER`, `ADMIN`, `TEACHER`, `STUDENT`,
  `PARENT`; min. 16 chars, distinct per role) for the seed invocation
  only; environment-supplied passwords are never echoed.
- Re-running a seed is idempotent: it changes no passwords and prints no
  credentials (previously issued passwords keep working but are not
  recoverable). Use `--rotate-passwords` to explicitly issue fresh
  passwords for an existing demo tenant (this also revokes its sessions),
  or `--refresh`/`--force` to rebuild it.

## Contributing / continuing this build

This project is being built phase by phase (see the roadmap in
`PROJECT_MEMORY.md`). Each phase: design → implement → test → document,
before moving to the next. Tenant isolation is treated as the most
security-critical property in the system — any change touching a model,
permission class, or viewset must keep (or extend) the isolation tests
green.
