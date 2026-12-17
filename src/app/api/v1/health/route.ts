import { NextResponse } from 'next/server';
import { getDb } from '@/lib/server-db';

export async function GET() {
  try {
    const db = getDb();
    db.prepare('SELECT 1 as ok').get();
    return NextResponse.json({ status: 'ok', database: 'connected', service: 'FIX IT API' });
  } catch (err) {
    return NextResponse.json({ status: 'error', detail: String(err) }, { status: 500 });
  }
}
