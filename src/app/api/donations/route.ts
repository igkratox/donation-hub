import { NextRequest } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { sendDonationApprovalRequest } from '@/lib/telegram';
import { corsJson, corsPreflight } from '@/lib/cors';

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
};

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

function buildUserKey(email: string, username: string, phone: string): string | null {
  if (email) return `email:${email.toLowerCase()}`;
  if (username) return `username:${username.toLowerCase()}`;
  if (phone) return `phone:${phone}`;
  return null;
}

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get('content-type') || '';

    let projectId = '';
    let projectName = '';
    let donorName = '';
    let isAnonymous = false;
    let senderNumber = '';
    let donorContact = '';
    let userUsername = '';
    let userEmail = '';
    let userPhone = '';
    let amount = 0;
    let currency = 'BDT';
    let method = '';
    let trxId = '';
    let message = '';
    let screenshotFile: File | null = null;

    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      projectId = String(form.get('projectId') || '').trim();
      projectName = String(form.get('projectName') || '').trim();
      donorName = String(form.get('donorName') || '').trim();
      isAnonymous = String(form.get('isAnonymous') || '').toLowerCase() === 'true';
      senderNumber = String(form.get('senderNumber') || '').trim();
      donorContact = String(form.get('donorContact') || '').trim();
      userUsername = String(form.get('userUsername') || '').trim();
      userEmail = String(form.get('userEmail') || '').trim();
      userPhone = String(form.get('userPhone') || '').trim();
      amount = Number(form.get('amount'));
      currency = String(form.get('currency') || 'BDT').trim() || 'BDT';
      method = String(form.get('method') || '').trim().toLowerCase();
      trxId = String(form.get('trxId') || '').trim();
      message = String(form.get('message') || '').trim();
      const file = form.get('screenshot');
      if (file instanceof File && file.size > 0) {
        screenshotFile = file;
      }
    } else {
      const body = await req.json();
      projectId = String(body.projectId || '').trim();
      projectName = String(body.projectName || '').trim();
      donorName = String(body.donorName || '').trim();
      isAnonymous = Boolean(body.isAnonymous);
      senderNumber = String(body.senderNumber || '').trim();
      donorContact = String(body.donorContact || '').trim();
      userUsername = String(body.userUsername || '').trim();
      userEmail = String(body.userEmail || '').trim();
      userPhone = String(body.userPhone || '').trim();
      amount = Number(body.amount);
      currency = String(body.currency || 'BDT').trim() || 'BDT';
      method = String(body.method || '').trim().toLowerCase();
      trxId = String(body.trxId || '').trim();
      message = String(body.message || '').trim();
    }

    if (!projectId || !/^[a-zA-Z0-9_-]{2,64}$/.test(projectId)) {
      return corsJson({ error: 'Invalid projectId.' }, 400);
    }
    if (!donorName || donorName.length > 80) {
      return corsJson({ error: 'Please enter your name.' }, 400);
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) {
      return corsJson({ error: 'Please enter a valid donation amount.' }, 400);
    }
    if (!method || !/^[a-z0-9_-]{1,40}$/.test(method)) {
      return corsJson({ error: 'Invalid payment method.' }, 400);
    }
    if (message && !donorContact) {
      return corsJson(
        { error: 'Please provide a contact way (Telegram/WhatsApp/Email) so I can reply to your message.' },
        400
      );
    }

    const supabase = getSupabaseAdmin();

    // Register connected project
    await supabase
      .from('projects')
      .upsert(
        {
          id: projectId,
          name: projectName || projectId,
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

    // Check if this method is a link/card checkout or MFS/QR
    const { data: methodRow } = await supabase
      .from('payment_methods')
      .select('type')
      .eq('id', method)
      .maybeSingle();

    const isLinkMethod = methodRow?.type === 'link' || method === 'visa';
    if (!isLinkMethod) {
      if (!senderNumber) {
        return corsJson(
          { error: 'Please enter the phone number you sent the money from.' },
          400
        );
      }
      if (!trxId) {
        return corsJson({ error: 'Transaction ID (TrxID) is required.' }, 400);
      }
    }

    let screenshotUrl: string | null = null;

    if (screenshotFile) {
      const ext = ALLOWED_IMAGE_TYPES[screenshotFile.type];
      if (!ext) {
        return corsJson(
          { error: 'Screenshot must be a PNG, JPG, or WebP image.' },
          400
        );
      }
      if (screenshotFile.size > MAX_FILE_BYTES) {
        return corsJson({ error: 'Screenshot must be under 5 MB.' }, 400);
      }

      const filePath = `${projectId}/${crypto.randomUUID()}.${ext}`;
      const buffer = Buffer.from(await screenshotFile.arrayBuffer());
      const { error: uploadError } = await supabase.storage
        .from('donation-screenshots')
        .upload(filePath, buffer, {
          contentType: screenshotFile.type,
          upsert: false,
        });

      if (uploadError) {
        return corsJson(
          { error: `Screenshot upload failed: ${uploadError.message}` },
          500
        );
      }

      const { data: publicUrlData } = supabase.storage
        .from('donation-screenshots')
        .getPublicUrl(filePath);
      screenshotUrl = publicUrlData.publicUrl;
    }

    const userKey = buildUserKey(userEmail, userUsername, userPhone);

    const { data: inserted, error: insertError } = await supabase
      .from('donations')
      .insert({
        project_id: projectId,
        project_name: projectName || null,
        donor_name: donorName,
        is_anonymous: isAnonymous,
        sender_number: senderNumber || null,
        donor_contact: donorContact ? donorContact.slice(0, 120) : null,
        user_key: userKey,
        user_username: userUsername || null,
        user_email: userEmail || null,
        user_phone: userPhone || null,
        amount,
        currency,
        method,
        trx_id: trxId || null,
        message: message ? message.slice(0, 300) : null,
        screenshot_url: screenshotUrl,
        status: 'pending',
      })
      .select('id')
      .single();

    if (insertError || !inserted) {
      return corsJson(
        { error: `Database error: ${insertError?.message || 'Insert failed'}` },
        500
      );
    }

    let telegramSent = false;
    try {
      const telegramMsgId = await sendDonationApprovalRequest({
        id: inserted.id,
        projectId,
        projectName: projectName || null,
        donorName,
        isAnonymous,
        senderNumber: senderNumber || null,
        donorContact: donorContact ? donorContact.slice(0, 120) : null,
        userUsername: userUsername || null,
        userEmail: userEmail || null,
        userPhone: userPhone || null,
        amount,
        currency,
        method,
        trxId: trxId || null,
        message: message ? message.slice(0, 300) : null,
        screenshotUrl,
      });

      if (telegramMsgId) {
        await supabase
          .from('donations')
          .update({ telegram_message_id: telegramMsgId })
          .eq('id', inserted.id);
      }
      telegramSent = true;
    } catch (tgErr) {
      console.error('Telegram notification error:', tgErr);
    }

    return corsJson(
      {
        ok: true,
        id: inserted.id,
        status: 'pending',
        telegramSent,
      },
      201
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unexpected server error';
    return corsJson({ error: msg }, 500);
  }
}
