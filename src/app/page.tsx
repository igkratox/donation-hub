import { DonationPanel } from '@/components/DonationPanel';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 py-12 px-4">
      <div className="max-w-3xl mx-auto space-y-10">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold tracking-tight text-white">
            Donation Hub
          </h1>
          <p className="text-sm text-slate-400">
            Centralized, reusable donation panel with Telegram approval &amp; live project leaderboards.
          </p>
        </div>

        <DonationPanel
          projectId="demo-project"
          projectName="Demo Project"
        />

        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">
            Use in Any Future Project
          </h2>

          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-400">
              Option A: Plain HTML / Any Website (1-line embed)
            </div>
            <pre className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 text-xs text-emerald-300 overflow-x-auto">
{`<div id="donation-hub" data-project="my-new-project" data-name="My New Project"></div>
<script src="https://YOUR-DOMAIN.vercel.app/embed.js"></script>`}
            </pre>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-400">
              Option B: React / Next.js Component
            </div>
            <pre className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 text-xs text-sky-300 overflow-x-auto">
{`<DonationPanel
  projectId="my-new-project"
  projectName="My New Project"
  apiBaseUrl="https://YOUR-DOMAIN.vercel.app"
/>`}
            </pre>
          </div>
        </section>
      </div>
    </main>
  );
}
