import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';

const ALLOWED_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif',
  '.txt', '.md', '.json', '.py', '.js', '.ts', '.tsx', '.css', '.html', '.sql',
]);

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;

  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    if (!file || !file.name) {
      return NextResponse.json({ detail: 'File is required' }, { status: 400 });
    }

    const ext = path.extname(file.name).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        { detail: `File type '${ext}' is not permitted.` },
        { status: 400 }
      );
    }

    const arrayBuf = await file.arrayBuffer();
    if (arrayBuf.byteLength > MAX_BYTES) {
      return NextResponse.json({ detail: 'File exceeds maximum size of 5 MB' }, { status: 413 });
    }

    const uploadDir = path.join(process.cwd(), 'public', 'uploads');
    fs.mkdirSync(uploadDir, { recursive: true });
    const safeName = `${crypto.randomUUID()}${ext}`;
    fs.writeFileSync(path.join(uploadDir, safeName), Buffer.from(arrayBuf));

    return NextResponse.json(
      {
        filename: path.basename(file.name),
        url: `/uploads/${safeName}`,
        size: arrayBuf.byteLength,
        content_type: file.type || 'application/octet-stream',
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ detail: 'Failed to process upload' }, { status: 400 });
  }
}
