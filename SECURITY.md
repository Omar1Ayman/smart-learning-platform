# Security

Security is treated as a property of every feature, not a feature of its
own bolted on at the end (spec §38). This document is the honest,
continuously-updated status of that — including what is **not** done yet.
Anyone extending this project should update this file in the same commit
that changes anything security-relevant.

## 1. Authorization model

No permission decision in this codebase is made with a single
`if user.is_admin` check. Every tenant-scoped endpoint goes through the
five-layer chain documented in `ARCHITECTURE.md` §2: Authentication →
Tenant → Role → Object → Relationship → DB query. Concretely:

- **Tenant** comes only from `request.user.tenant`, resolved server-side
  after signature verification and a fresh DB lookup. It is never read from
  a request body, query param, header, or trusted from a JWT claim (the
  JWT does carry a `tenant_id` claim, but that's for the *frontend's*
  convenience — e.g. showing the tenant name without an extra request — the
  backend re-derives it from the DB on every request; see
  `TenantContextMixin` in `apps/common/mixins.py`).
- **UUIDs are not authorization** (spec §98). Every object endpoint still
  runs `IsSameTenantObject`, so knowing/guessing a UUID from another tenant
  gets you a 404, not the object.
- **Foreign keys can't cross tenants**: relational serializer fields (e.g.
  `Term.academic_year`) have their `queryset` scoped to `request.tenant`
  at serializer init time — a foreign tenant's id isn't rejected with a
  permissions error that would confirm the id exists, it's simply not a
  valid choice, the same response you'd get for a made-up id.
- **Read visibility can be narrower than tenant membership.** Tenant
  isolation says "you can't see another tenant's data"; that's necessary
  but not sufficient — spec §12/§13 also require a Teacher to see only
  their own assignment scope and a Student to see only their own record.
  `EnrollmentViewSet.get_queryset()` implements this: it starts from the
  same tenant-scoped queryset every other endpoint uses, then narrows it
  further by `request.user.role`. A Teacher fetching an out-of-scope
  enrollment by direct ID gets 404, the same as a genuine cross-tenant
  request — it's simply outside their queryset, not a special case.
- **Some resources are staff-only, not just write-restricted.** Most
  endpoints let every authenticated tenant member read and restrict only
  writes (`IsAdminForWriteActions`/`IsStaffForWriteActions`). The
  Question Bank is different: `IsStaffMember` refuses STUDENT on *every*
  method, because being able to browse question text ahead of time is
  close enough to seeing the answer key that read access itself needs
  gating, not just write access.
- **Review/approval authority excludes the author, structurally.**
  `QuestionViewSet`'s `approve`/`reject` actions check
  `question.created_by_id == request.user.id` and refuse with `403`
  regardless of the caller's role — OWNER and ADMIN included, not just
  TEACHER (spec §29 names Teachers specifically; this codebase applies
  the same rule to everyone who can author a question, deliberately
  stricter — see PROJECT_MEMORY.md's Phase 7 decisions).

## 2. Threat checklist (spec §38) — current status

| Threat                         | Status        | Notes |
|--------------------------------|----------------|-------|
| IDOR                            | Mitigated      | `IsSameTenantObject` on every detail/update/delete route; tested in `test_tenant_isolation.py`. |
| BOLA                            | Mitigated      | Same mechanism as IDOR — object-level check runs regardless of role. |
| Broken access control           | Mitigated       | Role checks (`HasRole`, `IsAdminForWriteActions`) gate every write. Read access on Enrollment is per-teacher-scoped (spec §12) via `TeacherAssignment`, tested in `test_enrollments.py`. Still MVP-scoped elsewhere: e.g. `TeacherAssignment`'s own list is tenant-wide, not narrowed to "your own assignments" (see PROJECT_MEMORY.md §15). |
| Privilege escalation            | Mitigated       | `role` is never a client-writable field on any serializer; only set server-side at signup (`OWNER`) or via the OWNER/ADMIN-only `/api/v1/users/` endpoint, which itself rejects `role=OWNER` (`UserCreateSerializer.validate_role`) — there is exactly one OWNER per tenant, set at signup, never created after the fact. |
| Mass assignment                 | Mitigated       | Serializers use explicit `fields` allow-lists, never `fields = "__all__"`; `tenant` and `role` are excluded from every writable serializer. Tested explicitly: `test_tampered_tenant_claim_is_ignored`. |
| Sensitive data exposure         | Mitigated (current scope) | No password hashes or internal permission flags are ever put in a serializer's `fields`. `ContentSerializer.file` is `write_only` — the API never returns a direct file path. Text content is rendered as plain text by React, never as HTML (no `dangerouslySetInnerHTML`). `QuestionSerializer` **does** include `accepted_answers`/`explanation`/`QuestionOption.is_correct` — deliberately, since it's the staff-authoring shape and `IsStaffMember` means no STUDENT request ever reaches it. **Phase 9 must not reuse this serializer for anything a student's browser receives** — a dedicated student-facing shape that structurally omits these fields is listed as required in PROJECT_MEMORY.md §5/§13, not optional polish. |
| SQL injection                   | Mitigated       | Django ORM only, no raw SQL anywhere in the codebase yet. |
| XSS                              | Mitigated (current scope) | React escapes by default; no `dangerouslySetInnerHTML` used. Will matter more once rich content/branding (spec §91, "no unsafe HTML/JS from a tenant") is built. |
| CSRF                             | Partially mitigated | API writes require bearer tokens. The refresh cookie uses `SameSite=None` when the frontend and API are on separate sites; the refresh endpoint now rejects a supplied `Origin` outside the exact CORS allow-list. Browser refresh requests must send `Origin`. |
| SSRF                             | Not yet applicable | No server-side outbound fetch of user-supplied URLs exists yet; will need review when content-by-URL or webhook features are added. |
| File upload attacks             | Mitigated (no AV scan) | `apps/content/validators.py`: extension whitelist per content type, a real MIME sniff of the file's bytes via `python-magic` (a PNG renamed `.pdf` is rejected — tested), and a per-type size cap. Files are served only through the authenticated `ContentViewSet.download` action; there is no `/media/...` route at all. **Not done:** malware/antivirus scanning (`Content.scan_status` is the hook; nothing populates it). |
| Path traversal                  | Mitigated       | Stored filenames are a fresh UUID plus a sanitized extension (`generate_storage_filename`); nothing from the uploaded name reaches the storage path. Django's multipart parser also strips directory components first — a second, independent layer. Tested with a `../../etc/passwd.pdf` upload. |
| Rate-limit abuse / brute force  | Partially mitigated | Scoped DRF throttles cover login, signup, password reset, refresh, 2FA, password change, import/export, and exam events. The default cache is per-process; configure a shared cache before running multiple backend instances. |
| Session attacks                 | Partially mitigated | Refresh tokens rotate on use and are blacklisted after rotation. The refresh cookie is `httpOnly`, `Secure` in production, and scoped to `/api/v1/auth/`; production may use `SameSite=None` for a separate frontend domain. |
| JWT misuse                      | Mitigated       | Signature-verified on every request; short expiry; claims are advisory only (see §1) — the DB row is always the source of truth for role/tenant. |
| CORS misconfiguration           | Mitigated by configuration | Production settings require explicit HTTPS origins in `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS`. The deployed values still need a live browser smoke test. |

## 3. Password & credential handling

Passwords are hashed with Django's default PBKDF2 hasher (never stored or
logged in plaintext). `DJANGO_SECRET_KEY` and DB credentials live in
environment variables only (`.env`, gitignored) — `.env.example` documents
every variable without real values. **This must be rotated before any real
deployment**; the checked-in example is a development placeholder.

Administrators do not set or send users' passwords. New accounts receive a
single-use, three-day email invitation to choose their own password; if the
invitation cannot be delivered, account creation is rolled back.

Demo seed commands (`seed_demo_school`, `seed_demo_data`,
`reset_and_seed`) are the one exception to invitation-based provisioning,
and are guarded accordingly (`apps/common/seed_guard.py`, tested in
`backend/tests/test_seed_guard.py`): no fixed demo passwords exist in code
or docs; each seeded account gets a unique random password printed once
to the operator after commit (or an operator-supplied
`SMART_DEMO_SEED_<ROLE>_PASSWORD`, never echoed). With `DEBUG=False` a
seed refuses to run — before any database write, including creation of
the `reset_and_seed` platform superuser — unless both the
`--allow-demo-seed` flag and `SMART_ALLOW_DEMO_SEED=I_UNDERSTAND_THIS_CREATES_DEMO_ACCOUNTS`
are present; destructive variants additionally require `--confirm`, and
the legacy `ALLOW_DEMO_SEED=1` is not accepted. Idempotent re-runs print
no credentials and change no passwords; `--rotate-passwords` is the
explicit rotation path and revokes the accounts' sessions. Demo seeds
must only ever run against a disposable demo database, and the opt-in
environment variable must be unset immediately afterwards.

Two-factor authentication (TOTP) is **mandatory for the platform admin
and tenant OWNERs** (`apps/common/two_factor_enforcement.py`). Rollout
is staged so nobody is locked out on deploy: `TWO_FACTOR_ENFORCEMENT`
defaults to `grace` (required users are warned via the login/`me`
payloads and a frontend banner, nothing is blocked). The operator
starts blocking either by setting `TWO_FACTOR_ENFORCEMENT=enforce` or
by setting `TWO_FACTOR_ENFORCE_AFTER` to an ISO deadline, after which
enforcement switches on automatically. In enforce mode, a required
user who has not enrolled is refused (403, code
`two_factor_required`) on every authenticated endpoint except 2FA
setup/enable, `me`, logout, and change-password; mandated accounts
also cannot disable 2FA while the policy is on. Other roles are
unaffected.

## 4. Error handling

`apps/common/exceptions.py` wraps every DRF error response into a
consistent `{"error": {...}}` shape. With `DEBUG=False` (the only
acceptable prod setting — enforced by `config/settings/prod.py` raising if
`DJANGO_DEBUG` is unset), Django never serializes a Python traceback into an
API response.

## 5. Anti-cheat is a detection layer, not the security boundary

To be explicit about a distinction the product spec itself insists on
(§64/§98): disabling right-click, blocking F12, or hiding a button are UX
deterrents at best and are never treated as security controls in this
codebase. The actual boundary for exam integrity, once the exam engine
exists, is server-side timer enforcement, server-side scoring, attempt
limits, and target restrictions — event logging (tab-hidden, copy attempts,
etc.) only adds visibility on top of that boundary, per the anti-cheat
design in `ARCHITECTURE.md` §8.

## 6. Known gaps (reviewed 2026-11-28)

- **Shared throttle storage is not configured.** Scoped limits are active,
  but Django's default local-memory cache is isolated per worker/serverless
  instance. Use a shared Redis-compatible cache before horizontal scaling
  or relying on the limits as a global abuse barrier.
- **Audit logging is incomplete.** The audit service covers key account,
  academic, promotion, and question-review actions; it is not yet a complete
  immutable record of every sensitive read and write.
- **Uploads have no malware scanning and use filesystem storage.** The
  extension/MIME/size checks and authenticated download path help, but do not
  make untrusted files safe. Serverless filesystems are ephemeral; configure
  private object storage and a scanning workflow before accepting school
  records or media at scale. Large video uploads should bypass the API server.
- **No independent penetration test.** Automated tests cover known tenant
  isolation and role-boundary cases; a third-party assessment is still
  needed before a broad commercial launch.
- **Production provider behavior has not been verified by local checks.**
  Run live checks for email delivery, cookie/CORS behavior, persistent file
  storage, backups, and a database restore against the actual services.
- **Payments are not integrated.** Subscription changes still use the
  platform's manual billing workflow; use a payment provider only after
  confirming tax, refund, and school procurement requirements for the market.
- **Student data needs an operating policy.** Before enrolling real students,
  define who can access records, retention/deletion rules, parent access,
  support access, and incident response for the applicable jurisdictions.

## 7. Dependency review

_Reviewed: 2026-11-28._ `npm audit --audit-level=moderate` reported no known
frontend vulnerabilities, and `pip-audit -r requirements/base.txt` reported
no known backend vulnerabilities. The backend pins now use Django 5.2.19,
DRF 3.18.3, django-filter 26.2, SimpleJWT 5.5.1, and PyJWT 2.15.0. CI runs
both advisory checks on pushes and pull requests.

The production build currently emits a React 18 compatibility warning from
Next.js 16. The build passes, but plan and test a React 19 upgrade before
moving to a Next.js release that drops React 18 support.
