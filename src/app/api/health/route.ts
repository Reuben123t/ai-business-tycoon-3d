import { NextResponse } from 'next/server';
import { getPersistenceMode } from '@/lib/db/store';

export async function GET() {
  return NextResponse.json({
    ok: true,
    persistenceMode: getPersistenceMode(),
    vercelEnv: process.env.VERCEL_ENV || undefined,
  });
}
