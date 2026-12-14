export interface DonationTelegramPayload {
  id: string;
  projectId: string;
  projectName?: string | null;
  donorName: string;
  isAnonymous?: boolean;
  senderNumber?: string | null;
  donorContact?: string | null;
  userUsername?: string | null;
  userEmail?: string | null;
  userPhone?: string | null;
  amount: number;
  currency: string;
  method: string;
  trxId?: string | null;
  message?: string | null;
  screenshotUrl?: string | null;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function getBotConfig() {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (process.env.TELEGRAM_ADMIN_CHAT_ID || '').trim();
  if (!token || !chatId) {
    throw new Error('Missing TELEGRAM_BOT_TOKEN or TELEGRAM_ADMIN_CHAT_ID in environment.');
  }
  return { token, chatId };
}

export function buildApprovalKeyboard(donationId: string) {
  return {
    inline_keyboard: [
      [
        { text: 'Approve', callback_data: `approve:${donationId}` },
        { text: 'Reject', callback_data: `reject:${donationId}` },
      ],
      [{ text: 'Edit Amount', callback_data: `editamt:${donationId}` }],
    ],
  };
}

export function formatDonationCaption(payload: DonationTelegramPayload, statusLabel?: string): string {
  const lines = [
    statusLabel ? `<b>${escapeHtml(statusLabel)}</b>` : '<b>New Donation Request</b>',
    '',
    `<b>Project:</b> ${escapeHtml(payload.projectName || payload.projectId)} (<code>${escapeHtml(payload.projectId)}</code>)`,
    `<b>Donor Name:</b> ${escapeHtml(payload.donorName)}${payload.isAnonymous ? ' <i>(Anonymous on Leaderboard)</i>' : ''}`,
    `<b>Amount:</b> ${escapeHtml(String(payload.amount))} ${escapeHtml(payload.currency)}`,
    `<b>Method:</b> ${escapeHtml(payload.method.toUpperCase())}`,
  ];

  if (payload.senderNumber) {
    lines.push(`<b>Sender Number:</b> <code>${escapeHtml(payload.senderNumber)}</code>`);
  }
  if (payload.trxId) {
    lines.push(`<b>TrxID:</b> <code>${escapeHtml(payload.trxId)}</code>`);
  }

  const accountParts: string[] = [];
  if (payload.userUsername) accountParts.push(`@${escapeHtml(payload.userUsername)}`);
  if (payload.userEmail) accountParts.push(escapeHtml(payload.userEmail));
  if (payload.userPhone) accountParts.push(escapeHtml(payload.userPhone));
  if (accountParts.length > 0) {
    lines.push(`<b>Account:</b> ${accountParts.join(' | ')}`);
  }

  if (payload.message) {
    lines.push(`<b>Message:</b> ${escapeHtml(payload.message)}`);
  }
  if (payload.donorContact) {
    lines.push(`<b>Reply Contact:</b> <code>${escapeHtml(payload.donorContact)}</code>`);
  }
  lines.push(`<b>ID:</b> <code>${escapeHtml(payload.id)}</code>`);
  return lines.join('\n');
}

export async function sendDonationApprovalRequest(
  payload: DonationTelegramPayload
): Promise<number | null> {
  const { token, chatId } = getBotConfig();
  const caption = formatDonationCaption(payload);
  const replyMarkup = buildApprovalKeyboard(payload.id);
  const baseUrl = `https://api.telegram.org/bot${token}`;

  if (payload.screenshotUrl) {
    const res = await fetch(`${baseUrl}/sendPhoto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        photo: payload.screenshotUrl,
        caption,
        parse_mode: 'HTML',
        reply_markup: replyMarkup,
      }),
    });
    const data = await res.json();
    if (data.ok) return data.result?.message_id ?? null;
  }

  const res = await fetch(`${baseUrl}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: payload.screenshotUrl
        ? `${caption}\n\n<b>Screenshot:</b> ${escapeHtml(payload.screenshotUrl)}`
        : caption,
      parse_mode: 'HTML',
      reply_markup: replyMarkup,
    }),
  });
  const data = await res.json();
  if (!data.ok) {
    throw new Error(`Telegram API error: ${data.description || 'Unknown error'}`);
  }
  return data.result?.message_id ?? null;
}

export async function sendTelegramMessage(
  chatId: number | string,
  text: string,
  replyMarkup?: unknown
) {
  const { token } = getBotConfig();
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    }),
  });
  const data = await res.json();
  if (!data.ok) {
    console.error('sendTelegramMessage failed:', data);
  }
}

export async function answerCallbackQuery(callbackQueryId: string, text: string) {
  const { token } = getBotConfig();
  await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ callback_query_id: callbackQueryId, text }),
  });
}

export async function updateTelegramApprovalMessage(
  chatId: number | string,
  messageId: number,
  hasPhoto: boolean,
  updatedCaption: string,
  replyMarkup: unknown = { inline_keyboard: [] }
) {
  const { token } = getBotConfig();
  const endpoint = hasPhoto ? 'editMessageCaption' : 'editMessageText';
  const body = hasPhoto
    ? {
        chat_id: chatId,
        message_id: messageId,
        caption: updatedCaption,
        parse_mode: 'HTML',
        reply_markup: replyMarkup,
      }
    : {
        chat_id: chatId,
        message_id: messageId,
        text: updatedCaption,
        parse_mode: 'HTML',
        reply_markup: replyMarkup,
      };

  await fetch(`https://api.telegram.org/bot${token}/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export async function downloadTelegramFile(
  fileId: string
): Promise<{ buffer: Buffer; ext: string; contentType: string }> {
  const { token } = getBotConfig();
  const infoRes = await fetch(
    `https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`
  );
  const info = await infoRes.json();
  if (!info.ok || !info.result?.file_path) {
    throw new Error('Could not fetch file info from Telegram.');
  }

  const filePath: string = info.result.file_path;
  const fileRes = await fetch(
    `https://api.telegram.org/file/bot${token}/${filePath}`
  );
  if (!fileRes.ok) {
    throw new Error('Could not download file from Telegram.');
  }

  const ext = (filePath.split('.').pop() || 'jpg').toLowerCase();
  const contentType =
    ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

  return {
    buffer: Buffer.from(await fileRes.arrayBuffer()),
    ext,
    contentType,
  };
}
