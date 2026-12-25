import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { authenticateRequest, requireRole } from '@/lib/server-auth';
import { getDb, newId, nowIso } from '@/lib/server-db';
/* eslint-disable @typescript-eslint/no-explicit-any */

const CODE_LIMIT = 30000;
const TEXT_LIMIT = 12000;

type Feature = 'bug' | 'review' | 'hints' | 'task';

const prompts: Record<Feature, string> = {
  bug: 'Act as a patient senior developer. Explain the supplied code and error using these headings: Error Summary, Root Cause, Explanation, Suggested Fix, Learning Point. Include a corrected example only when the request asks for one.',
  review: 'Act as a senior code reviewer. Return structured feedback with: Overall Assessment, Potential Bugs, Code Quality, Improvement Suggestions, Learning Recommendations.',
  hints: 'Act as a supportive programming tutor. For assigned-task hints, never reveal the complete solution. Return: Hint Level, Concept, Suggested Direction, Next Step.',
  task: 'Act as a patient technical mentor. Explain the assigned task requirements, break it into smaller steps, define unfamiliar technical terms, and suggest a possible implementation strategy. Do not provide a complete solution.',
};

function text(value: unknown, max: number) {
  const result = typeof value === 'string' ? value.trim() : '';
  return result.slice(0, max);
}

function requestHash(value: unknown) {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if ('error' in auth) return auth.error;
  const forbidden = requireRole(auth.user, ['DEVELOPER']);
  if (forbidden) return forbidden;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ detail: 'Invalid JSON request' }, { status: 400 });
  }

  const feature = body?.feature as Feature;
  if (!['bug', 'review', 'hints', 'task'].includes(feature)) {
    return NextResponse.json({ detail: 'Invalid feature' }, { status: 400 });
  }

  const code = text(body?.code, CODE_LIMIT);
  const error = text(body?.error, TEXT_LIMIT);
  const language = text(body?.language, 40) || 'Unknown';
  const taskId = text(body?.task_id, 100);
  const hintLevel = Math.min(3, Math.max(1, Number(body?.hint_level || 1)));
  const db = await getDb();

  let task: any = null;
  if (taskId || feature === 'hints' || feature === 'task') {
    if (!taskId) return NextResponse.json({ detail: 'task_id is required for task assistance' }, { status: 400 });
    const result = await db.query(
      'SELECT * FROM tickets WHERE id = $1',
      [taskId]
    );
    task = result.rows[0];
    if (!task) return NextResponse.json({ detail: 'Task not found' }, { status: 404 });
    if (task.assigned_developer_id !== auth.user.id) {
      return NextResponse.json({ detail: 'You are not authorized to use AI for this task' }, { status: 403 });
    }
  }

  if (feature === 'bug' && (!code || (!error && body?.include_code_example !== true))) {
    return NextResponse.json({ detail: 'Code and error details are required' }, { status: 400 });
  }
  if (feature === 'review' && !code) {
    return NextResponse.json({ detail: 'Code is required' }, { status: 400 });
  }
  if (code.length > CODE_LIMIT) {
    return NextResponse.json({ detail: `Code exceeds ${CODE_LIMIT} characters` }, { status: 400 });
  }

  const taskContext = task
    ? `Assigned task: ${task.title}\nDescription: ${task.description}\nProblem: ${task.problem_statement}\nExpected: ${task.expected_behaviour}\nTechnologies: ${task.technologies}`
    : '';
  const userContent = [
    taskContext,
    code ? `Language: ${language}\nCode:\n${code}` : '',
    error ? `Error:\n${error}` : '',
    feature === 'hints' ? `Return hint level ${hintLevel} only.` : '',
    body?.include_code_example ? 'Include a corrected code example.' : '',
  ].filter(Boolean).join('\n\n');

  const apiKey = process.env.SARVAM_API_KEY;
  const model = process.env.SARVAM_MODEL || 'sarvam-105b';
  if (!apiKey) {
    await db.query(
      'INSERT INTO ai_conversations (id,user_id,ticket_id,feature,model,request_hash,status,error_code,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [newId(), auth.user.id, taskId || null, feature, model, requestHash(body), 'error', 'SARVAM_NOT_CONFIGURED', nowIso()]
    );
    return NextResponse.json({ detail: 'AI service is not configured' }, { status: 503 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);
  try {
    const upstream = await fetch('https://api.sarvam.ai/v2/chat/completions', {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: prompts[feature] },
          { role: 'user', content: userContent },
        ],
        temperature: 0.2,
        max_tokens: 2500,
      }),
      signal: controller.signal,
    });

    const payload = await upstream.json().catch(() => null) as any;
    if (!upstream.ok) {
      const errorCode = String(payload?.error?.code || payload?.code || `HTTP_${upstream.status}`);
      await db.query(
        'INSERT INTO ai_conversations (id,user_id,ticket_id,feature,model,request_hash,status,error_code,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [newId(), auth.user.id, taskId || null, feature, model, requestHash(body), 'error', errorCode, nowIso()]
      );
      return NextResponse.json({ detail: 'AI provider request failed', error_code: errorCode }, { status: 502 });
    }

    const output = payload?.choices?.[0]?.message?.content;
    if (typeof output !== 'string' || !output.trim()) {
      await db.query(
        'INSERT INTO ai_conversations (id,user_id,ticket_id,feature,model,request_hash,status,error_code,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [newId(), auth.user.id, taskId || null, feature, model, requestHash(body), 'error', 'EMPTY_RESPONSE', nowIso()]
      );
      return NextResponse.json({ detail: 'AI provider returned an empty response' }, { status: 502 });
    }

    await db.query(
      'INSERT INTO ai_conversations (id,user_id,ticket_id,feature,model,request_hash,response_text,status,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [newId(), auth.user.id, taskId || null, feature, model, requestHash(body), output.slice(0, 20000), 'success', nowIso()]
    );
    return NextResponse.json({ feature, response: output });
  } catch (error: any) {
    const errorCode = error?.name === 'AbortError' ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE';
    await db.query(
      'INSERT INTO ai_conversations (id,user_id,ticket_id,feature,model,request_hash,status,error_code,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [newId(), auth.user.id, taskId || null, feature, model, requestHash(body), 'error', errorCode, nowIso()]
    );
    return NextResponse.json({ detail: errorCode === 'TIMEOUT' ? 'AI request timed out' : 'AI provider unavailable', error_code: errorCode }, { status: 502 });
  } finally {
    clearTimeout(timeout);
  }
}
