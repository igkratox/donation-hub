import { NextRequest } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { corsJson, corsPreflight } from '@/lib/cors';

interface DonationRow {
  id: string;
  donor_name: string;
  is_anonymous: boolean;
  user_key: string | null;
  amount: number;
  currency: string;
  method: string;
  message: string | null;
  created_at: string;
  approved_at: string | null;
}

export function OPTIONS() {
  return corsPreflight();
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = (searchParams.get('project_id') || '').trim();
    const projectName = (searchParams.get('project_name') || '').trim();
    const limitParam = Number(searchParams.get('limit') || '20');
    const limit = Math.min(Math.max(Number.isFinite(limitParam) ? limitParam : 20, 1), 100);

    if (!projectId) {
      return corsJson({ error: 'project_id query parameter is required.' }, 400);
    }

    const supabase = getSupabaseAdmin();

    // Auto-register connected project
    if (/^[a-zA-Z0-9_-]{2,64}$/.test(projectId)) {
      await supabase
        .from('projects')
        .upsert(
          {
            id: projectId,
            ...(projectName ? { name: projectName } : {}),
            last_seen_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
    }

    const { data: donations, error } = await supabase
      .from('donations')
      .select(
        'id, donor_name, is_anonymous, user_key, amount, currency, method, message, created_at, approved_at'
      )
      .eq('project_id', projectId)
      .eq('status', 'approved')
      .order('created_at', { ascending: false });

    if (error) {
      return corsJson({ error: error.message }, 500);
    }

    const rows = (donations || []) as DonationRow[];
    const totalAmount = rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);

    // Merge repeat donations from the same logged-in account (user_key)
    const mergedMap = new Map<string, DonationRow>();
    const standalone: DonationRow[] = [];

    for (const row of rows) {
      const amt = Number(row.amount || 0);
      if (row.user_key) {
        const existing = mergedMap.get(row.user_key);
        if (existing) {
          existing.amount = Number(existing.amount) + amt;
          if (!existing.message && row.message) {
            existing.message = row.message;
          }
        } else {
          mergedMap.set(row.user_key, { ...row, amount: amt });
        }
      } else {
        standalone.push({ ...row, amount: amt });
      }
    }

    const combined = [...mergedMap.values(), ...standalone]
      .sort((a, b) => {
        if (b.amount !== a.amount) return b.amount - a.amount;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      })
      .slice(0, limit)
      .map((row) => ({
        id: row.id,
        donor_name: row.is_anonymous ? 'Anonymous' : row.donor_name,
        is_anonymous: Boolean(row.is_anonymous),
        amount: row.amount,
        currency: row.currency,
        method: row.method,
        message: row.message,
        created_at: row.created_at,
        approved_at: row.approved_at,
      }));

    return corsJson({
      projectId,
      totalAmount,
      donorCount: mergedMap.size + standalone.length,
      donations: combined,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unexpected server error';
    return corsJson({ error: msg }, 500);
  }
}
