import { NextRequest } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { corsJson, corsPreflight } from '@/lib/cors';

const ALLOWED_EVENTS = new Set([
  'visit',
  'check',
  'pass',
  'miss',
  'donate_click',
  'leaderboard_click',
]);

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const projectId = String(body?.project_id || '').trim().slice(0, 80);
    const eventType = String(body?.event_type || '').trim();
    const meta = body?.meta && typeof body.meta === 'object' ? body.meta : {};

    if (!projectId || !ALLOWED_EVENTS.has(eventType)) {
      return corsJson({ error: 'Invalid project_id or event_type' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from('site_events').insert({
      project_id: projectId,
      event_type: eventType,
      meta,
    });

    if (error) {
      return corsJson({ error: error.message }, { status: 500 });
    }
    return corsJson({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to track event';
    return corsJson({ error: message }, { status: 500 });
  }
}
