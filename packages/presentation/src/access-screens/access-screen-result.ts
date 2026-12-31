import type { Result } from '@hackathon/core';
export const unavailable = <T,>(): Promise<Result<T>> => Promise.resolve({ ok: false, error: 'unavailable' });
