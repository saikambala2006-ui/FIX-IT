import { NextResponse } from 'next/server';
import { getDb } from '@/lib/server-db';

export async function GET() {
  try {
    const db = await getDb();
    (await db.query("SELECT 1 as ok", [])).rows[0];
    return NextResponse.json({ status: 'ok', database: 'connected', service: 'FIX IT API' });
  } catch (err) {
    return NextResponse.json({ status: 'error', detail: String(err) }, { status: 500 });
  }
}
