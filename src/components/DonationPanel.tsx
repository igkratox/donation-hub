'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  EyeOff,
  Heart,
  ImagePlus,
  Loader2,
  QrCode,
  Send,
  Trophy,
  X,
} from 'lucide-react';
import { PAYMENT_CONFIG, PAYMENT_METHODS } from '@/config/payment';

export interface DynamicPaymentMethod {
  id: string;
  label: string;
  type: 'number' | 'qr' | 'link';
  value: string | null;
  qr_url: string | null;
  logo_url: string | null;
  accent: string;
  instruction: string | null;
}

export interface LeaderboardEntry {
  id: string;
  donor_name: string;
  is_anonymous?: boolean;
  amount: number;
  currency: string;
  method: string;
  message: string | null;
  created_at: string;
}

export interface DonationUserContext {
  name?: string;
  username?: string;
  email?: string;
  phone?: string;
}

export interface DonationPanelProps {
  projectId: string;
  projectName?: string;
  title?: string;
  subtitle?: string;
  apiBaseUrl?: string;
  user?: DonationUserContext;
  initialTab?: 'donate' | 'leaderboard';
}

interface MethodTheme {
  accent: string;
  headerBg: string;
  border: string;
  submitBg: string;
  badgeBg: string;
}

const METHOD_THEMES: Record<string, MethodTheme> = {
  bkash: {
    accent: '#E2136E',
    headerBg: 'linear-gradient(135deg, rgba(226,19,110,0.28) 0%, rgba(15,23,42,0.96) 75%)',
    border: 'rgba(226,19,110,0.45)',
    submitBg: '#E2136E',
    badgeBg: 'rgba(226,19,110,0.18)',
  },
  nagad: {
    accent: '#F6921E',
    headerBg: 'linear-gradient(135deg, rgba(246,146,30,0.28) 0%, rgba(15,23,42,0.96) 75%)',
    border: 'rgba(246,146,30,0.45)',
    submitBg: '#EA580C',
    badgeBg: 'rgba(246,146,30,0.18)',
  },
  rocket: {
    accent: '#8C3494',
    headerBg: 'linear-gradient(135deg, rgba(140,52,148,0.34) 0%, rgba(15,23,42,0.96) 75%)',
    border: 'rgba(168,85,247,0.45)',
    submitBg: '#9333EA',
    badgeBg: 'rgba(140,52,148,0.22)',
  },
  bangla_qr: {
    accent: '#00A859',
    headerBg: 'linear-gradient(135deg, rgba(0,168,89,0.26) 0%, rgba(15,23,42,0.96) 75%)',
    border: 'rgba(16,185,129,0.45)',
    submitBg: '#059669',
    badgeBg: 'rgba(0,168,89,0.18)',
  },
  visa: {
    accent: '#2563EB',
    headerBg: 'linear-gradient(135deg, rgba(26,31,113,0.55) 0%, rgba(37,99,235,0.22) 55%, rgba(15,23,42,0.96) 90%)',
    border: 'rgba(59,130,246,0.45)',
    submitBg: '#2563EB',
    badgeBg: 'rgba(37,99,235,0.2)',
  },
};

const DEFAULT_METHOD_LOGOS: Record<string, string> = {
  bkash: '/logos/bkash.svg',
  nagad: '/logos/nagad.svg',
  rocket: '/logos/rocket.svg',
  bangla_qr: '/logos/bangla-qr.svg',
  visa: '/logos/visa.svg',
};

const FALLBACK_METHODS: DynamicPaymentMethod[] = PAYMENT_METHODS.map((m) => ({
  id: m.id,
  label: m.label,
  type: m.id === 'bangla_qr' ? 'qr' : m.id === 'visa' ? 'link' : 'number',
  value:
    m.id === 'visa'
      ? PAYMENT_CONFIG.visaDonateUrl
      : m.number || null,
  qr_url: m.id === 'bangla_qr' ? PAYMENT_CONFIG.banglaQrUrl : null,
  logo_url: DEFAULT_METHOD_LOGOS[m.id] || null,
  accent: m.accent,
  instruction: m.instruction,
}));

export function DonationPanel({
  projectId,
  projectName,
  title = 'Support This Project',
  subtitle = 'Donate via bKash, Nagad, Rocket, Bangla QR, or Visa Card. Verified donors appear on the leaderboard.',
  apiBaseUrl = '',
  user,
  initialTab = 'donate',
}: DonationPanelProps) {
  const [activeTab, setActiveTab] = useState<'donate' | 'leaderboard'>(initialTab);
  const [methods, setMethods] = useState<DynamicPaymentMethod[]>(FALLBACK_METHODS);
  const [selectedMethodId, setSelectedMethodId] = useState<string>(
    FALLBACK_METHODS[0].id
  );
  const [copied, setCopied] = useState(false);

  // Form state
  const [donorName, setDonorName] = useState(user?.name || user?.username || '');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [senderNumber, setSenderNumber] = useState(user?.phone || '');
  const [donorContact, setDonorContact] = useState(
    user?.email || (user?.username ? `@${user.username}` : '') || ''
  );
  const [amount, setAmount] = useState('');
  const [trxId, setTrxId] = useState('');
  const [message, setMessage] = useState('');
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Leaderboard state
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [totalAmount, setTotalAmount] = useState(0);
  const [donorCount, setDonorCount] = useState(0);
  const [loadingBoard, setLoadingBoard] = useState(false);

  const activeConfig =
    methods.find((m) => m.id === selectedMethodId) || methods[0];

  const activeTheme: MethodTheme = METHOD_THEMES[activeConfig.id] || {
    accent: activeConfig.accent || '#3b82f6',
    headerBg: `linear-gradient(135deg, ${activeConfig.accent || '#3b82f6'}33 0%, rgba(15,23,42,0.96) 75%)`,
    border: `${activeConfig.accent || '#3b82f6'}66`,
    submitBg: activeConfig.accent || '#2563EB',
    badgeBg: `${activeConfig.accent || '#3b82f6'}26`,
  };

  const fetchLeaderboard = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setLoadingBoard(true);
      try {
        const res = await fetch(
          `${apiBaseUrl}/api/leaderboard?project_id=${encodeURIComponent(projectId)}&limit=25`
        );
        if (!res.ok) return;
        const data = await res.json();
        setLeaderboard(data.donations || []);
        setTotalAmount(Number(data.totalAmount || 0));
        setDonorCount(Number(data.donorCount || 0));
      } catch {
        // Ignore transient fetch errors on initial load
      } finally {
        setLoadingBoard(false);
      }
    },
    [apiBaseUrl, projectId]
  );

  useEffect(() => {
    let active = true;

    fetch(`${apiBaseUrl}/api/payment-methods`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.methods?.length) return;
        setMethods(data.methods);
        setSelectedMethodId((prev) =>
          data.methods.some((m: DynamicPaymentMethod) => m.id === prev)
            ? prev
            : data.methods[0].id
        );
      })
      .catch(() => {});

    fetch(
      `${apiBaseUrl}/api/leaderboard?project_id=${encodeURIComponent(projectId)}&limit=25`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setLeaderboard(data.donations || []);
        setTotalAmount(Number(data.totalAmount || 0));
        setDonorCount(Number(data.donorCount || 0));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [apiBaseUrl, projectId]);

  const handleCopyNumber = async (num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadQr = async (qrUrl: string, methodId: string) => {
    try {
      const res = await fetch(qrUrl);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const ext = qrUrl.split('.').pop()?.split('?')[0] || 'png';
      a.download = `${methodId}-qr.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      window.open(qrUrl, '_blank');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setScreenshot(null);
      setScreenshotPreview(null);
      return;
    }
    setScreenshot(file);
    const reader = new FileReader();
    reader.onload = () => setScreenshotPreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const clearScreenshot = () => {
    setScreenshot(null);
    setScreenshotPreview(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitResult(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append('projectId', projectId);
      if (projectName) formData.append('projectName', projectName);
      formData.append('donorName', donorName.trim());
      formData.append('isAnonymous', String(isAnonymous));
      if (senderNumber.trim()) formData.append('senderNumber', senderNumber.trim());
      if (donorContact.trim()) formData.append('donorContact', donorContact.trim());
      if (user?.username) formData.append('userUsername', user.username);
      if (user?.email) formData.append('userEmail', user.email);
      if (user?.phone) formData.append('userPhone', user.phone);
      formData.append('amount', amount.trim());
      formData.append('currency', 'BDT');
      formData.append('method', activeConfig.id);
      if (trxId.trim()) formData.append('trxId', trxId.trim());
      if (message.trim()) formData.append('message', message.trim());
      if (screenshot) formData.append('screenshot', screenshot);

      const res = await fetch(`${apiBaseUrl}/api/donations`, {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        setSubmitResult({
          type: 'error',
          text: data.error || 'Could not submit donation. Please try again.',
        });
        return;
      }

      setSubmitResult({
        type: 'success',
        text: 'Thank you! Your donation request was sent for verification. Once approved, it will appear on the leaderboard.',
      });
      setDonorName(user?.name || user?.username || '');
      setIsAnonymous(false);
      setSenderNumber(user?.phone || '');
      setDonorContact(
        user?.email || (user?.username ? `@${user.username}` : '') || ''
      );
      setAmount('');
      setTrxId('');
      setMessage('');
      clearScreenshot();
    } catch {
      setSubmitResult({
        type: 'error',
        text: 'Network error. Please check your connection and try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const methodLabelMap = new Map(methods.map((m) => [m.id, m.label]));

  return (
    <div
      className="w-full max-w-2xl mx-auto rounded-2xl border bg-slate-900/95 text-slate-100 shadow-2xl overflow-hidden transition-colors duration-300"
      style={{ borderColor: activeTheme.border }}
    >
      {/* Header */}
      <div
        className="p-6 border-b transition-all duration-300"
        style={{ background: activeTheme.headerBg, borderColor: activeTheme.border }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div
              className="inline-flex items-center gap-2 text-xs font-medium px-2.5 py-1 rounded-full border mb-2"
              style={{
                backgroundColor: activeTheme.badgeBg,
                borderColor: activeTheme.border,
                color: '#fff',
              }}
            >
              <Heart className="w-3.5 h-3.5" style={{ color: activeTheme.accent, fill: activeTheme.accent }} />
              <span>{projectName || projectId}</span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-white">{title}</h2>
            <p className="text-sm text-slate-400 mt-1">{subtitle}</p>
          </div>

          <div className="flex items-center gap-3 bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-2.5">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                Total Raised
              </div>
              <div className="text-lg font-bold text-emerald-400">
                ৳{totalAmount.toLocaleString()}
              </div>
            </div>
            <div className="h-7 w-px bg-slate-800" />
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                Supporters
              </div>
              <div className="text-lg font-bold text-white">{donorCount}</div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-2 mt-5">
          <button
            type="button"
            onClick={() => setActiveTab('donate')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
              activeTab === 'donate'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Heart className="w-4 h-4" />
            Donate
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('leaderboard');
              fetchLeaderboard(true);
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
              activeTab === 'leaderboard'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Trophy className="w-4 h-4" />
            Leaderboard ({donorCount})
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-6">
        {activeTab === 'donate' ? (
          <div className="space-y-6">
            {/* Payment Method Selector */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                1. Choose Payment Method
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                {methods.map((method) => {
                  const isActive = activeConfig.id === method.id;
                  const logoSrc = method.logo_url || DEFAULT_METHOD_LOGOS[method.id];
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setSelectedMethodId(method.id)}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                        isActive
                          ? 'border-white bg-slate-800 text-white shadow-sm'
                          : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      {logoSrc ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={logoSrc}
                          alt={method.label}
                          className="w-5 h-5 rounded-md object-contain shrink-0"
                        />
                      ) : (
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: method.accent }}
                        />
                      )}
                      <span className="truncate">{method.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Payment Details Box */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
              {activeConfig.instruction && (
                <p className="text-xs text-slate-300">{activeConfig.instruction}</p>
              )}

              {activeConfig.type === 'number' && activeConfig.value && (
                <div className="flex items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-lg px-3.5 py-2.5">
                  <div>
                    <div className="text-[11px] text-slate-400">
                      {activeConfig.label} Number
                    </div>
                    <div className="text-base font-mono font-bold text-white tracking-wide">
                      {activeConfig.value}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyNumber(activeConfig.value!)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 transition"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {activeConfig.qr_url && (
                <div className="flex flex-col sm:flex-row items-center gap-4 bg-slate-900 border border-slate-800 rounded-lg p-4">
                  <div className="bg-white p-2 rounded-xl shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeConfig.qr_url}
                      alt={`${activeConfig.label} QR`}
                      className="w-36 h-40 object-contain"
                    />
                  </div>
                  <div className="space-y-2.5 text-center sm:text-left">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                      <QrCode className="w-4 h-4" />
                      <span>{activeConfig.label}</span>
                    </div>
                    <p className="text-xs text-slate-400">
                      Scan with your mobile banking app or download the QR code image.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadQr(activeConfig.qr_url!, activeConfig.id)
                      }
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download QR Code</span>
                    </button>
                  </div>
                </div>
              )}

              {activeConfig.type === 'link' && activeConfig.value && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-lg p-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-400">
                      <CreditCard className="w-4 h-4" />
                      <span>{activeConfig.label} Checkout</span>
                    </div>
                    <p className="text-xs text-slate-400">
                      Complete your payment on our checkout page, then submit your name &amp; reference below to join the leaderboard.
                    </p>
                  </div>
                  <a
                    href={activeConfig.value}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white shrink-0 transition"
                  >
                    <span>Pay Now</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>

            {/* Submission Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                2. Submit Donation Details for Verification
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={donorName}
                    onChange={(e) => setDonorName(e.target.value)}
                    placeholder="e.g. Rafiq Islam"
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-slate-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Amount (BDT ৳) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 500"
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-slate-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    {activeConfig.type === 'link'
                      ? 'Sender Phone (Optional)'
                      : 'Sender Phone Number *'}
                  </label>
                  <input
                    type="tel"
                    required={activeConfig.type !== 'link'}
                    value={senderNumber}
                    onChange={(e) => setSenderNumber(e.target.value)}
                    placeholder="Number you sent from (017...)"
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-mono text-white placeholder:text-slate-500 focus:border-slate-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Transaction ID (TrxID){' '}
                    {activeConfig.type === 'link' ? '(Optional)' : '*'}
                  </label>
                  <input
                    type="text"
                    required={activeConfig.type !== 'link'}
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value)}
                    placeholder={
                      activeConfig.type === 'link'
                        ? 'Card order/ref ID'
                        : 'e.g. BGH7X9K2M1'
                    }
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-mono text-white placeholder:text-slate-500 focus:border-slate-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Screenshot (Optional, max 5MB)
                </label>
                {screenshotPreview ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={screenshotPreview}
                        alt="Preview"
                        className="w-7 h-7 rounded object-cover shrink-0"
                      />
                      <span className="text-xs text-slate-300 truncate">
                        {screenshot?.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={clearScreenshot}
                      className="text-slate-400 hover:text-white p-1"
                      aria-label="Remove screenshot"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center gap-2 w-full rounded-lg border border-dashed border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-400 hover:border-slate-500 hover:text-slate-200 cursor-pointer transition">
                    <ImagePlus className="w-4 h-4 shrink-0" />
                    <span>Upload payment screenshot</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <label className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 cursor-pointer select-none hover:border-slate-700 transition">
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-emerald-500 focus:ring-0"
                />
                <EyeOff className="w-4 h-4 text-slate-400 shrink-0" />
                <div className="text-xs">
                  <span className="font-medium text-slate-200">
                    Send Anonymously
                  </span>
                  <span className="text-slate-400 ml-1.5">
                    (Shows &ldquo;Anonymous&rdquo; on public leaderboard; only admin sees your details)
                  </span>
                </div>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Custom Message (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Write a personal note or message..."
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-slate-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Your Contact Way {message.trim() ? '* (For personal reply)' : '(Optional)'}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    required={message.trim().length > 0}
                    value={donorContact}
                    onChange={(e) => setDonorContact(e.target.value)}
                    placeholder="Telegram @user, WhatsApp, or Email"
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-slate-500 focus:outline-none"
                  />
                </div>
              </div>

              {submitResult && (
                <div
                  className={`rounded-lg px-3.5 py-2.5 text-xs border ${
                    submitResult.type === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  {submitResult.text}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl text-white hover:opacity-90 disabled:opacity-60 font-semibold text-sm py-2.5 transition"
                style={{ backgroundColor: activeTheme.submitBg }}
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending to verification...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Submit Donation Request</span>
                  </>
                )}
              </button>
            </form>
          </div>
        ) : (
          /* Leaderboard Tab */
          <div className="space-y-3">
            {loadingBoard ? (
              <div className="py-12 flex items-center justify-center text-slate-400 text-sm gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading leaderboard...</span>
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="py-10 px-4 text-center rounded-xl border border-dashed border-slate-800 bg-slate-950/50 space-y-2">
                <div className="text-2xl">🏆</div>
                <p className="text-sm font-semibold text-slate-200">
                  এই প্রজেক্টের জন্য এখনো কেউ ডোনেট করেনি!
                </p>
                <p className="text-xs text-slate-400">
                  যেকোনো অ্যামাউন্ট ডোনেট করে লিডারবোর্ডে ১ম হয়ে যান!
                </p>
              </div>
            ) : (
              leaderboard.map((entry, idx) => {
                const rankIcon =
                  idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                return (
                  <div
                    key={entry.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-sm font-bold shrink-0">
                        {rankIcon}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-white truncate">
                            {entry.donor_name}
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-slate-800 text-slate-300 border-slate-700">
                            {methodLabelMap.get(entry.method) || entry.method}
                          </span>
                        </div>
                        {entry.message && (
                          <p className="text-xs text-slate-400 mt-1 break-words">
                            &ldquo;{entry.message}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold text-emerald-400">
                        ৳{Number(entry.amount).toLocaleString()}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {new Date(entry.created_at).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
