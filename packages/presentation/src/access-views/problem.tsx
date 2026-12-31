'use client';
import { AccessNotice } from '@hackathon/ui';
import type { ActionState } from './access-view-types';
import { accessErrorMessage } from './access-error-message';
export function Problem({ errorCode }: ActionState) {
  return errorCode ? <AccessNotice kind="error">{accessErrorMessage(errorCode)}</AccessNotice> : null;
}
