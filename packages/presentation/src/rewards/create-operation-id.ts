/** Web secure context; native must inject an audited cryptographic UUID source if unavailable. */
export function createSecureOperationId():string {
  const crypto=globalThis.crypto;
  if (typeof crypto?.randomUUID !== 'function') throw new Error('Identificador seguro indisponível');
  return crypto.randomUUID();
}
