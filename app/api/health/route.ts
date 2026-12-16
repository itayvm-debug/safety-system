import { NextResponse } from 'next/server';
import { SYSTEM_VERSION } from '@/lib/system/version';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// No auth — public liveness probe for load balancers and uptime monitors
export async function GET() {
  return NextResponse.json({
    status: 'ok',
    version: SYSTEM_VERSION,
    // the deployed commit — the app compares it with its own (AppUpdateWatcher)
    build: process.env.VERCEL_GIT_COMMIT_SHA ?? '',
    timestamp: new Date().toISOString(),
  });
}
