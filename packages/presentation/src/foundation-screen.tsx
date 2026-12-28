'use client';

import { useState } from 'react';
import { ConnectionCard } from '@hackathon/ui';

type ProbeResult = 'available' | 'unavailable' | 'config-unavailable';
type ProbeState = ProbeResult | 'idle' | 'checking';

export function FoundationScreen({ probeBackend }: { probeBackend?: () => Promise<ProbeResult> }) {
  const [confirmed, setConfirmed] = useState(false);
  const [backend, setBackend] = useState<ProbeState>('idle');
  async function checkBackend() {
    if (!probeBackend || backend === 'checking') return;
    setBackend('checking');
    try {
      setBackend(await probeBackend());
    } catch {
      setBackend('unavailable');
    }
  }
  return <ConnectionCard confirmed={confirmed} onConfirm={() => setConfirmed(true)}
    backendStatus={probeBackend ? backend : undefined} onProbe={checkBackend} />;
}
