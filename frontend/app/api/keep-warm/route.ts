/**
 * Free keep-warm: Vercel Schedules (Hobby: every 15 min, beta) calls
 * this route, which pings the Django backend /health/ (SELECT 1) so
 * the Python function + Neon connection stay warm and the first real
 * login/dashboard after idle is not a 30-60s cold start.
 * No auth data, no user data — health only.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  const apiBase =
    process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";
  const healthUrl = `${new URL(apiBase).origin}/health/`;
  const started = Date.now();
  try {
    const res = await fetch(healthUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
    return Response.json(
      { ok: res.ok, backendStatus: res.status, ms: Date.now() - started },
      { status: res.ok ? 200 : 502, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return Response.json(
      { ok: false, ms: Date.now() - started },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
