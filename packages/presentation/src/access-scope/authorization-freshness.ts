export const authorizationFreshnessMs=5000;
export function isFreshAuthorization(startedAt:number,receivedAt:number,now:number){
  const transit=receivedAt-startedAt, age=now-startedAt;
  return startedAt>0&&transit>=0&&transit<authorizationFreshnessMs&&age>=transit&&age<authorizationFreshnessMs;
}
