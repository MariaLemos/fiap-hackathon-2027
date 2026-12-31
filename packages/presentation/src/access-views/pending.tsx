'use client';
import { AccessNotice } from '@hackathon/ui';
import type { ActionState } from './access-view-types';
export function Pending({ pending }: ActionState) {
  return pending ? <AccessNotice kind="info">Aguarde um momento…</AccessNotice> : null;
}
