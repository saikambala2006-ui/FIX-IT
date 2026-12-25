import { NextRequest, NextResponse } from 'next/server';
import { SarvamAIClient } from 'sarvamai';
import { authenticateRequest } from '@/lib/server-auth';

const allowedTypes = new Set([
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/ogg',
  'audio/webm',
]);

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;

  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ detail: 'Sarvam speech-to-text is not configured' }, { status: 503 });
  }

  const form = await req.formData();
  const file = form.get('file');
  const languageCode = String(form.get('language_code') || 'unknown');
  if (!(file instanceof Blob)) {
    return NextResponse.json({ detail: 'Audio file is required' }, { status: 400 });
  }
  const mimeType = file.type.toLowerCase().split(';')[0];
  if (!allowedTypes.has(mimeType) && mimeType !== 'application/octet-stream') {
    return NextResponse.json({ detail: 'Unsupported audio format' }, { status: 400 });
  }
  if (file.size > 10 * 1024 * 1024) {
    return NextResponse.json({ detail: 'Audio file exceeds 10 MB' }, { status: 400 });
  }

  try {
    const client = new SarvamAIClient({ apiSubscriptionKey: apiKey });
    const response = await client.speechToText.transcribe({
      file: file as Blob,
      model: 'saaras:v4',
      mode: 'transcribe',
      language_code: languageCode as Parameters<typeof client.speechToText.transcribe>[0]['language_code'],
    });
    return NextResponse.json({ transcript: response.transcript || '' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown Sarvam transcription error';
    return NextResponse.json({ detail: `Sarvam transcription failed: ${message}` }, { status: 502 });
  }
}
