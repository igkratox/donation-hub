import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import {
  answerCallbackQuery,
  buildApprovalKeyboard,
  downloadTelegramFile,
  escapeHtml,
  formatDonationCaption,
  sendTelegramMessage,
  updateTelegramApprovalMessage,
} from '@/lib/telegram';

interface TelegramPhotoSize {
  file_id: string;
}

interface TelegramMessage {
  message_id: number;
  chat: { id: number };
  from?: { id: number };
  text?: string;
  caption?: string;
  photo?: TelegramPhotoSize[];
  reply_to_message?: {
    message_id: number;
    text?: string;
  };
}

interface TelegramCallbackQuery {
  id: string;
  from: { id: number };
  data?: string;
  message?: TelegramMessage;
}

function isAdmin(userId?: number, chatId?: number): boolean {
  const adminChatId = (process.env.TELEGRAM_ADMIN_CHAT_ID || '').trim();
  if (!adminChatId) return false;
  return (
    String(userId ?? '') === String(adminChatId) ||
    String(chatId ?? '') === String(adminChatId)
  );
}

function slugifyId(label: string): string {
  return label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

const HELP_TEXT = [
  '<b>Donation Hub Admin Commands</b>',
  '',
  '<b>--- Payment Methods ---</b>',
  '<b>/methods</b> — List payment methods (with Delete buttons)',
  '<b>/addmethod</b> <code>Label | number/qr/link | value | instruction | #color</code>',
  '<b>/setnumber</b> <code>&lt;id&gt; &lt;number_or_url&gt;</code>',
  '<b>/delmethod</b> <code>&lt;id&gt;</code>',
  '<b>Photo + /setqr</b> (or <code>/setqr &lt;id&gt;</code>) — Upload QR image',
  '<b>Photo + /setlogo</b> <code>&lt;id&gt;</code> — Upload logo icon',
  '',
  '<b>--- Donors &amp; Projects ---</b>',
  '<b>/projects</b> — List all connected projects',
  '<b>/adddonor</b> <code>&lt;project_id or ALL&gt; | Name | Amount | Method | Message</code>',
  '  • Example: <code>/adddonor ALL | Karim | 500 | bkash | Direct support</code>',
  '<b>/donors</b> <code>&lt;project_id&gt;</code> — List donors with Remove buttons',
  '<b>/deldonor</b> <code>&lt;donation_id&gt;</code> (or <code>/deldonor ALL &lt;donor_name&gt;</code>)',
  '<b>/setamount</b> <code>&lt;donation_id&gt; &lt;new_amount&gt;</code> — Edit amount',
].join('\n');

async function updateDonationAmount(
  chatId: number,
  donationId: string,
  newAmount: number
) {
  const supabase = getSupabaseAdmin();
  const { data: donation, error } = await supabase
    .from('donations')
    .update({ amount: newAmount })
    .eq('id', donationId)
    .select('*')
    .single();

  if (error || !donation) {
    await sendTelegramMessage(chatId, `Donation <code>${escapeHtml(donationId)}</code> not found.`);
    return;
  }

  if (donation.telegram_message_id) {
    const caption = formatDonationCaption({
      id: donation.id,
      projectId: donation.project_id,
      projectName: donation.project_name,
      donorName: donation.donor_name,
      isAnonymous: donation.is_anonymous,
      senderNumber: donation.sender_number,
      donorContact: donation.donor_contact,
      userUsername: donation.user_username,
      userEmail: donation.user_email,
      userPhone: donation.user_phone,
      amount: donation.amount,
      currency: donation.currency,
      method: donation.method,
      trxId: donation.trx_id,
      message: donation.message,
      screenshotUrl: donation.screenshot_url,
    });

    await updateTelegramApprovalMessage(
      chatId,
      Number(donation.telegram_message_id),
      Boolean(donation.screenshot_url),
      caption,
      donation.status === 'pending'
        ? buildApprovalKeyboard(donation.id)
        : { inline_keyboard: [] }
    );
  }

  await sendTelegramMessage(
    chatId,
    `Updated amount for <b>${escapeHtml(donation.donor_name)}</b> to <b>${escapeHtml(String(newAmount))} ${escapeHtml(donation.currency)}</b>. You can now tap Approve.`
  );
}

async function handleAdminCommand(msg: TelegramMessage) {
  const chatId = msg.chat.id;
  const supabase = getSupabaseAdmin();

  // 0. Handle ForceReply for "Edit Amount"
  if (msg.reply_to_message?.text && msg.text) {
    const match = msg.reply_to_message.text.match(/Donation ID:\s*([a-f0-9-]{36})/i);
    if (match) {
      const donationId = match[1];
      const newAmount = Number(msg.text.trim());
      if (!Number.isFinite(newAmount) || newAmount <= 0 || newAmount > 10_000_000) {
        await sendTelegramMessage(chatId, 'Please reply with a valid positive number (e.g. <code>50</code>).');
        return;
      }
      await updateDonationAmount(chatId, donationId, newAmount);
      return;
    }
  }

  // 1. Photo upload commands (/setqr, /setlogo)
  if (msg.photo?.length && msg.caption) {
    const caption = msg.caption.trim();
    const [cmd, targetArg] = caption.split(/\s+/);
    const command = cmd.toLowerCase();

    if (command === '/setqr' || command === '/setlogo') {
      const methodId = (targetArg || (command === '/setqr' ? 'bangla_qr' : '')).toLowerCase();
      if (!methodId) {
        await sendTelegramMessage(
          chatId,
          'Please specify the method ID, e.g. <code>/setlogo bkash</code>'
        );
        return;
      }

      const largestPhoto = msg.photo[msg.photo.length - 1];
      const { buffer, ext, contentType } = await downloadTelegramFile(largestPhoto.file_id);
      const storagePath = `assets/${methodId}-${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('donation-screenshots')
        .upload(storagePath, buffer, { contentType, upsert: true });

      if (uploadError) {
        await sendTelegramMessage(chatId, `Upload failed: ${escapeHtml(uploadError.message)}`);
        return;
      }

      const { data: pub } = supabase.storage
        .from('donation-screenshots')
        .getPublicUrl(storagePath);

      const field = command === '/setqr' ? { qr_url: pub.publicUrl } : { logo_url: pub.publicUrl };
      const { error: updateErr } = await supabase
        .from('payment_methods')
        .update(field)
        .eq('id', methodId);

      if (updateErr) {
        await sendTelegramMessage(
          chatId,
          `Could not update <code>${escapeHtml(methodId)}</code>: ${escapeHtml(updateErr.message)}`
        );
        return;
      }

      await sendTelegramMessage(
        chatId,
        `Updated <b>${command === '/setqr' ? 'QR Image' : 'Logo'}</b> for <code>${escapeHtml(methodId)}</code>!`
      );
      return;
    }
  }

  const text = (msg.text || '').trim();
  if (!text.startsWith('/')) return;

  const [rawCmd, ...restParts] = text.split(/\s+/);
  const cmd = rawCmd.toLowerCase().split('@')[0];
  const rest = restParts.join(' ').trim();

  if (cmd === '/start' || cmd === '/help') {
    await sendTelegramMessage(chatId, HELP_TEXT);
    return;
  }

  if (cmd === '/projects') {
    const { data, error } = await supabase
      .from('projects')
      .select('id, name, last_seen_at')
      .order('last_seen_at', { ascending: false });

    if (error || !data?.length) {
      await sendTelegramMessage(chatId, 'No connected projects registered yet.');
      return;
    }

    const lines = data.map(
      (p) => `• <b>${escapeHtml(p.name || p.id)}</b> — <code>${escapeHtml(p.id)}</code>`
    );
    await sendTelegramMessage(chatId, `<b>Connected Projects:</b>\n\n${lines.join('\n')}`);
    return;
  }

  if (cmd === '/adddonor') {
    const parts = rest.split('|').map((s) => s.trim());
    const targetProject = parts[0];
    const donorName = parts[1];
    const amount = Number(parts[2]);
    const method = (parts[3] || 'bkash').toLowerCase();
    const message = parts[4] || null;

    if (!targetProject || !donorName || !Number.isFinite(amount) || amount <= 0) {
      await sendTelegramMessage(
        chatId,
        'Usage: <code>/adddonor &lt;project_id or ALL&gt; | Name | Amount | Method | Message</code>'
      );
      return;
    }

    let projectIds: string[] = [];
    if (targetProject.toUpperCase() === 'ALL') {
      const { data: projs } = await supabase.from('projects').select('id');
      projectIds = (projs || []).map((p) => p.id);
      if (projectIds.length === 0) {
        await sendTelegramMessage(
          chatId,
          'No connected projects found yet. Open a project once or specify a project_id.'
        );
        return;
      }
    } else {
      projectIds = [targetProject];
      await supabase
        .from('projects')
        .upsert({ id: targetProject, name: targetProject }, { onConflict: 'id' });
    }

    const now = new Date().toISOString();
    const rows = projectIds.map((pid) => ({
      project_id: pid,
      donor_name: donorName,
      amount,
      currency: 'BDT',
      method,
      message,
      status: 'approved',
      approved_at: now,
    }));

    const { error } = await supabase.from('donations').insert(rows);
    if (error) {
      await sendTelegramMessage(chatId, `Error: ${escapeHtml(error.message)}`);
      return;
    }

    await sendTelegramMessage(
      chatId,
      `Added <b>${escapeHtml(donorName)}</b> (<b>${escapeHtml(String(amount))} BDT</b>) to ${
        targetProject.toUpperCase() === 'ALL'
          ? `<b>all ${projectIds.length} connected projects</b>`
          : `<code>${escapeHtml(targetProject)}</code>`
      }!`
    );
    return;
  }

  if (cmd === '/donors') {
    const projectId = rest.trim();
    if (!projectId) {
      await sendTelegramMessage(chatId, 'Usage: <code>/donors &lt;project_id&gt;</code>');
      return;
    }

    const { data, error } = await supabase
      .from('donations')
      .select('id, donor_name, amount, currency, method')
      .eq('project_id', projectId)
      .eq('status', 'approved')
      .order('amount', { ascending: false })
      .limit(15);

    if (error || !data?.length) {
      await sendTelegramMessage(
        chatId,
        `No approved donors found for <code>${escapeHtml(projectId)}</code>.`
      );
      return;
    }

    const lines = data.map(
      (d) =>
        `• <b>${escapeHtml(d.donor_name)}</b> — ${d.amount} ${escapeHtml(d.currency)} [${escapeHtml(d.method)}] (<code>${escapeHtml(d.id)}</code>)`
    );

    const keyboard = data.map((d) => [
      {
        text: `Remove ${d.donor_name} (${d.amount})`,
        callback_data: `deldonor:${d.id}`,
      },
    ]);

    await sendTelegramMessage(
      chatId,
      `<b>Top Donors for <code>${escapeHtml(projectId)}</code>:</b>\n\n${lines.join('\n')}`,
      { inline_keyboard: keyboard }
    );
    return;
  }

  if (cmd === '/deldonor') {
    const parts = rest.split(/\s+/);
    if (parts[0]?.toUpperCase() === 'ALL' && parts.length >= 2) {
      const donorName = parts.slice(1).join(' ').trim();
      const { error } = await supabase
        .from('donations')
        .delete()
        .ilike('donor_name', donorName);

      if (error) {
        await sendTelegramMessage(chatId, `Error: ${escapeHtml(error.message)}`);
        return;
      }
      await sendTelegramMessage(
        chatId,
        `Removed all donations by <b>${escapeHtml(donorName)}</b> across all projects.`
      );
      return;
    }

    const id = rest.trim();
    if (!id) {
      await sendTelegramMessage(
        chatId,
        'Usage: <code>/deldonor &lt;donation_id&gt;</code> or <code>/deldonor ALL &lt;donor_name&gt;</code>'
      );
      return;
    }

    const { error } = await supabase.from('donations').delete().eq('id', id);
    if (error) {
      await sendTelegramMessage(chatId, `Error: ${escapeHtml(error.message)}`);
      return;
    }
    await sendTelegramMessage(chatId, `Removed donation <code>${escapeHtml(id)}</code>.`);
    return;
  }

  if (cmd === '/setamount') {
    const [donationId, amtStr] = rest.split(/\s+/);
    const newAmount = Number(amtStr);
    if (!donationId || !Number.isFinite(newAmount) || newAmount <= 0) {
      await sendTelegramMessage(
        chatId,
        'Usage: <code>/setamount &lt;donation_id&gt; &lt;new_amount&gt;</code>'
      );
      return;
    }
    await updateDonationAmount(chatId, donationId, newAmount);
    return;
  }

  if (cmd === '/methods') {
    const { data, error } = await supabase
      .from('payment_methods')
      .select('id, label, type, value, qr_url, logo_url')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error || !data?.length) {
      await sendTelegramMessage(chatId, 'No active payment methods found.');
      return;
    }

    const lines = data.map(
      (m) =>
        `• <b>${escapeHtml(m.label)}</b> (<code>${escapeHtml(m.id)}</code>) [${escapeHtml(m.type)}]${
          m.value ? ` — <code>${escapeHtml(m.value)}</code>` : ''
        }${m.qr_url ? ' [QR]' : ''}${m.logo_url ? ' [Logo]' : ''}`
    );

    const inlineKeyboard = data.map((m) => [
      { text: `Delete ${m.label}`, callback_data: `delmethod:${m.id}` },
    ]);

    await sendTelegramMessage(
      chatId,
      `<b>Active Payment Methods:</b>\n\n${lines.join('\n')}`,
      { inline_keyboard: inlineKeyboard }
    );
    return;
  }

  if (cmd === '/addmethod') {
    const parts = rest.split('|').map((s) => s.trim());
    const label = parts[0];
    const type = (parts[1] || 'number').toLowerCase();
    const value = parts[2] || null;
    const instruction =
      parts[3] ||
      (type === 'link'
        ? 'Complete payment via checkout link and submit reference below.'
        : 'Send money to the number above and submit Sender Number & TrxID below.');
    const accent = parts[4] || '#3b82f6';

    if (!label || !['number', 'qr', 'link'].includes(type)) {
      await sendTelegramMessage(
        chatId,
        'Usage: <code>/addmethod Label | number/qr/link | value | instruction | #color</code>'
      );
      return;
    }

    const id = slugifyId(label);
    const { error } = await supabase.from('payment_methods').upsert({
      id,
      label,
      type,
      value,
      instruction,
      accent,
      is_active: true,
    });

    if (error) {
      await sendTelegramMessage(chatId, `Error: ${escapeHtml(error.message)}`);
      return;
    }

    await sendTelegramMessage(
      chatId,
      `Saved payment method <b>${escapeHtml(label)}</b> (<code>${escapeHtml(id)}</code>)!`
    );
    return;
  }

  if (cmd === '/setnumber') {
    const [id, ...valParts] = rest.split(/\s+/);
    const newVal = valParts.join(' ').trim();
    if (!id || !newVal) {
      await sendTelegramMessage(
        chatId,
        'Usage: <code>/setnumber &lt;id&gt; &lt;number_or_url&gt;</code>'
      );
      return;
    }

    const { error } = await supabase
      .from('payment_methods')
      .update({ value: newVal })
      .eq('id', id.toLowerCase());

    if (error) {
      await sendTelegramMessage(chatId, `Error: ${escapeHtml(error.message)}`);
      return;
    }

    await sendTelegramMessage(
      chatId,
      `Updated <code>${escapeHtml(id.toLowerCase())}</code> to <code>${escapeHtml(newVal)}</code>.`
    );
    return;
  }

  if (cmd === '/delmethod') {
    const id = rest.toLowerCase();
    if (!id) {
      await sendTelegramMessage(chatId, 'Usage: <code>/delmethod &lt;id&gt;</code>');
      return;
    }

    const { error } = await supabase.from('payment_methods').delete().eq('id', id);
    if (error) {
      await sendTelegramMessage(chatId, `Error: ${escapeHtml(error.message)}`);
      return;
    }

    await sendTelegramMessage(chatId, `Deleted payment method <code>${escapeHtml(id)}</code>.`);
  }
}

export async function POST(req: NextRequest) {
  try {
    const expectedSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
    if (expectedSecret) {
      const receivedSecret = req.headers.get('x-telegram-bot-api-secret-token');
      if (receivedSecret !== expectedSecret) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
    }

    const update = await req.json();

    if (update.message) {
      const msg: TelegramMessage = update.message;
      if (isAdmin(msg.from?.id, msg.chat.id)) {
        await handleAdminCommand(msg);
      }
      return NextResponse.json({ ok: true });
    }

    const callback: TelegramCallbackQuery | undefined = update.callback_query;
    if (!callback?.data) {
      return NextResponse.json({ ok: true });
    }

    if (!isAdmin(callback.from.id, callback.message?.chat.id)) {
      await answerCallbackQuery(callback.id, 'Unauthorized user.');
      return NextResponse.json({ ok: true });
    }

    const [action, targetId] = callback.data.split(':');
    const supabase = getSupabaseAdmin();

    if (action === 'delmethod' && targetId) {
      const { error } = await supabase
        .from('payment_methods')
        .delete()
        .eq('id', targetId);

      await answerCallbackQuery(
        callback.id,
        error ? 'Could not delete method.' : `Deleted ${targetId}`
      );
      if (!error && callback.message) {
        await sendTelegramMessage(
          callback.message.chat.id,
          `Deleted payment method <code>${escapeHtml(targetId)}</code>.`
        );
      }
      return NextResponse.json({ ok: true });
    }

    if (action === 'deldonor' && targetId) {
      const { error } = await supabase
        .from('donations')
        .delete()
        .eq('id', targetId);

      await answerCallbackQuery(
        callback.id,
        error ? 'Could not remove donor.' : 'Removed from leaderboard.'
      );
      if (!error && callback.message) {
        await sendTelegramMessage(
          callback.message.chat.id,
          `Removed donation <code>${escapeHtml(targetId)}</code>.`
        );
      }
      return NextResponse.json({ ok: true });
    }

    if (action === 'editamt' && targetId && callback.message) {
      await answerCallbackQuery(callback.id, 'Reply with the corrected amount.');
      await sendTelegramMessage(
        callback.message.chat.id,
        `Reply to this message with the <b>new amount</b> (e.g. <code>10</code>).\nDonation ID: <code>${escapeHtml(targetId)}</code>`,
        { force_reply: true }
      );
      return NextResponse.json({ ok: true });
    }

    if ((action !== 'approve' && action !== 'reject') || !targetId) {
      await answerCallbackQuery(callback.id, 'Invalid action.');
      return NextResponse.json({ ok: true });
    }

    const newStatus = action === 'approve' ? 'approved' : 'rejected';
    const { data: donation, error } = await supabase
      .from('donations')
      .update({
        status: newStatus,
        approved_at: action === 'approve' ? new Date().toISOString() : null,
      })
      .eq('id', targetId)
      .select('*')
      .single();

    if (error || !donation) {
      await answerCallbackQuery(callback.id, 'Donation not found.');
      return NextResponse.json({ ok: true });
    }

    await answerCallbackQuery(
      callback.id,
      action === 'approve' ? 'Approved! Added to leaderboard.' : 'Rejected.'
    );

    if (callback.message) {
      const statusLabel =
        action === 'approve' ? 'APPROVED (Live on Leaderboard)' : 'REJECTED';
      const updatedCaption = formatDonationCaption(
        {
          id: donation.id,
          projectId: donation.project_id,
          projectName: donation.project_name,
          donorName: donation.donor_name,
          isAnonymous: donation.is_anonymous,
          senderNumber: donation.sender_number,
          donorContact: donation.donor_contact,
          userUsername: donation.user_username,
          userEmail: donation.user_email,
          userPhone: donation.user_phone,
          amount: donation.amount,
          currency: donation.currency,
          method: donation.method,
          trxId: donation.trx_id,
          message: donation.message,
          screenshotUrl: donation.screenshot_url,
        },
        statusLabel
      );

      await updateTelegramApprovalMessage(
        callback.message.chat.id,
        callback.message.message_id,
        Boolean(callback.message.photo?.length),
        updatedCaption
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Telegram webhook error:', err);
    return NextResponse.json({ ok: true });
  }
}
