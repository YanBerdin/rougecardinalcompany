import { NextResponse } from "next/server";

// Liveness probe for Sentry Uptime Monitoring (TASK115).
// Exercises the serverless function without touching Supabase: no DB query,
// no cookies, so uptime checks no longer generate API Gateway log lines.
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export function GET() {
  return NextResponse.json({ status: "ok" }, { headers: NO_STORE });
}

export function HEAD() {
  return new NextResponse(null, { status: 200, headers: NO_STORE });
}
