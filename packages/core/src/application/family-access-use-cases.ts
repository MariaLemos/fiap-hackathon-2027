import { isChildAvatarKey, type FamilyAccessPort, type Result } from './family-access';

const invalid = <T>(): Result<T> => ({ ok: false, error: 'validation_error' });
const nonempty = (value: string, max: number): boolean => typeof value === 'string' && value.trim().length >= 1 && value.trim().length <= max;
const uuid = (value: string): boolean => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const email = (value: string): boolean => nonempty(value, 254) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const password = (value: string): boolean => typeof value === 'string' && value.length >= 6 && value.length <= 1024;

/** Client-side input guard only; every authorization/rule is enforced by the backend. */
export function createFamilyAccessUseCases(port: FamilyAccessPort): FamilyAccessPort {
  return {
    signUpGuardian(input) { return email(input.email) && password(input.password)
      ? port.signUpGuardian({ email: input.email.trim(), password: input.password }) : Promise.resolve(invalid()); },
    loginGuardian(input) { return email(input.email) && password(input.password)
      ? port.loginGuardian({ email: input.email.trim(), password: input.password }) : Promise.resolve(invalid()); },
    signOut: () => port.signOut(),
    getContext: () => port.getContext(),
    createFamily(input) { return nonempty(input.name,100) && nonempty(input.guardianName,100) && nonempty(input.timezone,64)
      ? port.createFamily({ name: input.name.trim(), guardianName: input.guardianName.trim(), timezone: input.timezone }) : Promise.resolve(invalid()); },
    createChild(input) { return uuid(input.familyId) && nonempty(input.displayName,100)
      && (input.avatarKey == null || isChildAvatarKey(input.avatarKey))
      ? port.createChild({ familyId: input.familyId, displayName: input.displayName.trim(),
          ...(input.avatarKey === undefined ? {} : { avatarKey: input.avatarKey }) }) : Promise.resolve(invalid()); },
    generatePairingCode(input) { return uuid(input.childId) ? port.generatePairingCode(input) : Promise.resolve(invalid()); },
    // Invalid code attempts must be counted by the server; UI may show errors, but do not bypass limiter.
    pairChildDevice: input => port.pairChildDevice(input),
    listChildDevices(input) { return uuid(input.childId) ? port.listChildDevices(input) : Promise.resolve(invalid()); },
    revokeProfileAccess(input) { return uuid(input.accessId) ? port.revokeProfileAccess(input) : Promise.resolve(invalid()); },
    revokePairingCode(input) { return uuid(input.codeId) ? port.revokePairingCode(input) : Promise.resolve(invalid()); },
    subscribeIdentityChange: listener => port.subscribeIdentityChange(listener),
  };
}
