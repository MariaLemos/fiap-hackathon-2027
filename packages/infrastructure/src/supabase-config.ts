/**
 * Shared client configuration, no SDK, no ambient platform env access and no secrets.
 * Platform entry points must pass their explicit public env values.
 */
export type SupabaseClientConfig = Readonly<{ url: string; publishableKey: string }>;
export type SupabaseConfigResult =
  | { ok: true; config: SupabaseClientConfig }
  | { ok: false; reason: 'missing' | 'invalid-url' | 'invalid-public-key' };

function decodeBase64Url(value: string): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let output = '', buffer = 0, bits = 0;
  for (const char of value) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error('invalid base64url');
    buffer = (buffer << 6) | index;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      output += String.fromCharCode((buffer >> bits) & 255);
    }
  }
  return output;
}

function isPublicKey(key: string): boolean {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  const parts = key.split('.');
  if (parts.length !== 3 || parts.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) return false;
  try {
    // A local validation guard, not cryptographic verification or authorization.
    const payload: unknown = JSON.parse(decodeBase64Url(parts[1]));
    return typeof payload === 'object' && payload !== null && 'role' in payload && payload.role === 'anon';
  } catch {
    return false;
  }
}

export function resolveSupabaseConfig(
  urlValue: string | undefined,
  keyValue: string | undefined
): SupabaseConfigResult {
  const url = urlValue?.trim();
  const key = keyValue?.trim();
  if (!url || !key) return { ok: false, reason: 'missing' };
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return { ok: false, reason: 'invalid-url' };
  }
  const local = ['127.0.0.1', 'localhost', '10.0.2.2', '[::1]'].includes(target.hostname);
  if (
    !(target.protocol === 'https:' || (target.protocol === 'http:' && local)) ||
    target.username || target.password || target.search || target.hash || target.pathname !== '/'
  ) return { ok: false, reason: 'invalid-url' };
  if (!isPublicKey(key)) return { ok: false, reason: 'invalid-public-key' };
  return { ok: true, config: { url: target.origin, publishableKey: key } };
}
