import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/server-auth';

function extractFallback(transcript: string) {
  const compact = transcript.trim();
  const sentence = compact.split(/[.!?\n]/).find((value) => value.trim())?.trim() || compact;
  return {
    title: sentence.slice(0, 100) || 'Not provided',
    description: compact || 'Not provided',
    category: 'BUG',
    priority: /crash|critical|down|data loss/i.test(compact) ? 'CRITICAL' : /urgent|blocking/i.test(compact) ? 'HIGH' : 'MEDIUM',
    reproduction_steps: 'Not provided',
    expected_result: 'Not provided',
    actual_result: 'Not provided',
    department_or_technology: 'Not provided',
  };
}

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;

  const body = await req.json();
  const transcript = String(body?.transcript || '').trim();
  if (!transcript) return NextResponse.json({ detail: 'Transcript is required' }, { status: 400 });

  const apiKey = process.env.SARVAM_API_KEY;
  const model = process.env.SARVAM_TEXT_MODEL || 'sarvam-105b';
  const chatUrl = process.env.SARVAM_CHAT_URL || 'https://api.sarvam.ai/v1/chat/completions';
  if (!apiKey) return NextResponse.json({ detail: 'Sarvam ticket generation is not configured' }, { status: 503 });

  const prompt = `Extract a software ticket from this transcript. Do not invent missing details; use "Not provided" exactly for unavailable values. Return only valid JSON with keys title, description, category (BUG, FEATURE, IMPROVEMENT, TASK, API, DATABASE, UI/UX), priority (LOW, MEDIUM, HIGH, CRITICAL), reproduction_steps, expected_result, actual_result, department_or_technology.\n\nTranscript:\n${transcript}`;
  const upstream = await fetch(chatUrl, {
    method: 'POST',
    headers: { 'api-subscription-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0,
      response_format: { type: 'json_object' },
    }),
  });

  if (!upstream.ok) {
    return NextResponse.json({ ...extractFallback(transcript), source: 'transcript-parser', warning: 'Structured AI generation unavailable; review the extracted values.' });
  }

  const data = await upstream.json();
  const content = data?.choices?.[0]?.message?.content;
  try {
    const parsed = typeof content === 'string' ? JSON.parse(content) : content;
    return NextResponse.json({ ...extractFallback(transcript), ...parsed, source: model });
  } catch {
    return NextResponse.json({ ...extractFallback(transcript), source: 'transcript-parser', warning: 'Structured AI generation returned invalid JSON; review the extracted values.' });
  }
}
