'use client';

import React, { Suspense, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { DonationPanel } from '@/components/DonationPanel';

function EmbedContent() {
  const params = useSearchParams();
  const projectId = params.get('project') || 'default-project';
  const projectName = params.get('name') || undefined;
  const title = params.get('title') || undefined;
  const initialTab = params.get('tab') === 'leaderboard' ? 'leaderboard' : 'donate';

  const userName = params.get('user_name') || undefined;
  const userUsername = params.get('user_username') || undefined;
  const userEmail = params.get('user_email') || undefined;
  const userPhone = params.get('user_phone') || undefined;

  const hasUser = Boolean(userName || userUsername || userEmail || userPhone);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    let lastHeight = 0;
    const sendHeight = () => {
      const height = Math.ceil(el.getBoundingClientRect().height);
      if (height > 0 && height !== lastHeight) {
        lastHeight = height;
        window.parent?.postMessage(
          { type: 'donation-hub-resize', projectId, height },
          '*'
        );
      }
    };

    sendHeight();
    const observer = new ResizeObserver(sendHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [projectId]);

  return (
    <div ref={wrapperRef} className="p-2 bg-transparent">
      <DonationPanel
        projectId={projectId}
        projectName={projectName}
        title={title}
        initialTab={initialTab}
        user={
          hasUser
            ? {
                name: userName,
                username: userUsername,
                email: userEmail,
                phone: userPhone,
              }
            : undefined
        }
      />
    </div>
  );
}

export default function EmbedPage() {
  return (
    <Suspense fallback={<div className="p-6 text-center text-slate-400 text-sm">Loading...</div>}>
      <EmbedContent />
    </Suspense>
  );
}
