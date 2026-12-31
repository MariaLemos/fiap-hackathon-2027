import type { ReactNode } from 'react';
import type { AccessError,ChildSummary } from '@hackathon/core';
/** Presentation-only models. The integration owner supplies validated session state and callbacks. */
export type Frame = { logo: ReactNode };
export type ActionState = { pending?: boolean; errorCode?: AccessError };
export type FormAction = ActionState & { onSubmit: () => void };

export type ChildCardView = Pick<ChildSummary, 'id' | 'displayName'> & { avatarKey?: string|null };
export type PairingCodeView = { id: string; code: string; expiresAtLabel: string };
export type DeviceView = { id: string; label: string; createdAtLabel: string; revokedAtLabel: string | null };
