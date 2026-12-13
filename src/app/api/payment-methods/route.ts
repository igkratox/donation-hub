import { getSupabaseAdmin } from '@/lib/supabase';
import { corsJson, corsPreflight } from '@/lib/cors';

export function OPTIONS() {
  return corsPreflight();
}

export async function GET() {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('payment_methods')
      .select('id, label, type, value, qr_url, logo_url, accent, instruction, sort_order')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      return corsJson({ error: error.message }, 500);
    }

    return corsJson({ methods: data || [] });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unexpected server error';
    return corsJson({ error: msg }, 500);
  }
}
