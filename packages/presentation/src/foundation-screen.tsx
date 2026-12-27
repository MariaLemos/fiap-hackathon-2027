'use client';

import { useState } from 'react';
import { ConnectionCard } from '@hackathon/ui';

export function FoundationScreen() {
  const [confirmed, setConfirmed] = useState(false);
  return <ConnectionCard confirmed={confirmed} onConfirm={() => setConfirmed(true)} />;
}
