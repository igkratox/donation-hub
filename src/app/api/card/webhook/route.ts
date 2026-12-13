import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import {
  formatDonationCaption,
  getBotConfig,
  sendTelegramMessage,
} from '@/lib/telegram';

/**
 * Auto-approves card donations from Ko-fi, Buy Me a Coffee, or custom card webhooks
 * and posts them straight to the project's leaderboard + notifies you on Telegram.
 *
 * URL: POST /api/card/webhook?project_id=my-project&token=YOUR_TELEGRAM_WEBHOOK_SECRET
 */
export async function POST(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = (searchParams.get('project_id') || 'default-project').trim();
    const token = searchParams.get('token');
    const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;

    if (expectedSecret && token !== expectedSecret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const contentType = req.headers.get('content-type') || '';
    let payload: Record<string, unknown> = {};

    // Ko-fi sends application/x-www-form-urlencoded with `data=<json>`
    if (contentType.includes('application/x-www-form-urlencoded')) {
      const form = await req.formData();
      const rawData = form.get('data');
      payload = rawData ? JSON.parse(String(rawData)) : {};
    } else {
      payload = await req.json();
    }

    // Support Ko-fi, Buy Me a Coffee, or generic JSON webhook payloads
    const donorName = String(
      payload.from_name || payload.supporter_name || payload.donorName || 'Card Supporter'
    ).trim();
    const amount = Number(payload.amount || payload.total || 0);
    const currency = String(payload.currency || 'USD').toUpperCase();
    const trxId = String(
      payload.kofi_transaction_id || payload.transaction_id || payload.trxId || ''
    ).trim();
    const message = payload.message ? String(payload.message).slice(0, 300) : null;
    const userEmail = payload.email ? String(payload.email) : null;
    const isAnonymous = Boolean(payload.is_anonymous || payload.isAnonymous);

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: 'Invalid amount' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data: inserted, error } = await supabase
      .from('donations')
      .insert({
        project_id: projectId,
        donor_name: donorName,
        is_anonymous: isAnonymous,
        user_email: userEmail,
        amount,
        currency,
        method: 'visa',
        trx_id: trxId || null,
        message,
        status: 'approved',
        approved_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    if (error || !inserted) {
      return NextResponse.json({ error: error?.message || 'Insert failed' }, { status: 500 });
    }

    try {
      const { chatId } = getBotConfig();
      const caption = formatDonationCaption(
        {
          id: inserted.id,
          projectId,
          donorName,
          isAnonymous,
          userEmail,
          amount,
          currency,
          method: 'visa',
          trxId: trxId || null,
          message,
        },
        'AUTO-APPROVED (Card Payment)'
      );
      await sendTelegramMessage(chatId, caption);
    } catch (tgErr) {
      console.error('Telegram notify error:', tgErr);
    }

    return NextResponse.json({ ok: true, id: inserted.id, status: 'approved' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unexpected error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
