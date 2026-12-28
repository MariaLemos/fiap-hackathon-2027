import type { AccessContext, GuardianCredentials, Result } from './family-access';
export type GuardianInvitation = {id:string;email:string;createdAt:string;expiresAt:string;status:'pending'|'accepted'|'revoked'|'expired';delivery:'pending'|'sent'|'failed'};
export type GuardianMember = {id:string;profileId:string;displayName:string;isSelf:boolean};
export type GuardianCoordination = {invitations:GuardianInvitation[];members:GuardianMember[]};
export interface GuardianInvitePort {
  listGuardianInvites(input:{familyId:string}):Promise<Result<GuardianCoordination>>;
  issueGuardianInvite(input:{familyId:string;email:string}):Promise<Result<GuardianInvitation>>;
  resendGuardianInvite(input:{familyId:string;invitationId:string}):Promise<Result<GuardianInvitation>>;
  revokeGuardianInvite(input:{familyId:string;invitationId:string}):Promise<Result<null>>;
  revokeGuardianMembership(input:{familyId:string;membershipId:string}):Promise<Result<null>>;
  acceptGuardianInvite(input:{token:string;displayName:string;credentials?:GuardianCredentials}):Promise<Result<AccessContext>>;
}
