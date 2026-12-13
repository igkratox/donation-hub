export type PaymentMethodId = 'bkash' | 'nagad' | 'rocket' | 'bangla_qr' | 'visa';

export interface PaymentMethodConfig {
  id: PaymentMethodId;
  label: string;
  accent: string;
  badgeBg: string;
  number?: string;
  instruction: string;
}

export const PAYMENT_CONFIG = {
  bkashNumber: process.env.NEXT_PUBLIC_BKASH_NUMBER || '017XXXXXXXX',
  nagadNumber: process.env.NEXT_PUBLIC_NAGAD_NUMBER || '017XXXXXXXX',
  rocketNumber: process.env.NEXT_PUBLIC_ROCKET_NUMBER || '017XXXXXXXX',
  banglaQrUrl: process.env.NEXT_PUBLIC_BANGLA_QR_URL || '/bangla-qr.svg',
  visaDonateUrl: process.env.NEXT_PUBLIC_VISA_DONATE_URL || 'https://ko-fi.com/yourhandle',
};

export const PAYMENT_METHODS: PaymentMethodConfig[] = [
  {
    id: 'bkash',
    label: 'bKash',
    accent: '#E2136E',
    badgeBg: 'bg-pink-500/15 text-pink-400 border-pink-500/30',
    number: PAYMENT_CONFIG.bkashNumber,
    instruction: 'bKash App -> Send Money -> Enter number & amount -> Submit TrxID below.',
  },
  {
    id: 'nagad',
    label: 'Nagad',
    accent: '#F6921E',
    badgeBg: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
    number: PAYMENT_CONFIG.nagadNumber,
    instruction: 'Nagad App -> Send Money -> Enter number & amount -> Submit TrxID below.',
  },
  {
    id: 'rocket',
    label: 'Rocket',
    accent: '#8C3494',
    badgeBg: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
    number: PAYMENT_CONFIG.rocketNumber,
    instruction: 'Rocket App -> Send Money -> Enter number & amount -> Submit TrxID below.',
  },
  {
    id: 'bangla_qr',
    label: 'Bangla QR',
    accent: '#00A859',
    badgeBg: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    instruction: 'Scan with bKash, Nagad, Rocket, or any Bangla QR banking app. Or download the QR.',
  },
  {
    id: 'visa',
    label: 'Visa / Card',
    accent: '#2563EB',
    badgeBg: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    instruction: 'Donate internationally or locally using Visa / Mastercard via our card checkout link.',
  },
];
