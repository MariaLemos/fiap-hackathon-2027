import { deliverInvite } from './delivery.ts';
const env=(name:string)=>Deno.env.get(name);
const cors={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,apikey,content-type,x-client-info','access-control-allow-methods':'POST,OPTIONS','cache-control':'no-store'};
const respond=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'content-type':'application/json'}});
const failure=(error:string)=>respond({ok:false,error});
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
async function boundedJson(req:Request):Promise<unknown>{
  const max=4096;
  if(!req.body) throw new Error('invalid body');
  const size=req.headers.get('content-length');
  if(size!==null && (!/^\d+$/.test(size)||Number(size)>max)) { await req.body.cancel().catch(()=>{}); throw new Error('invalid body'); }
  const reader=req.body.getReader();
  const buffer=new Uint8Array(max);
  let length=0;
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done) break;
      if(value.byteLength>max-length){await reader.cancel().catch(()=>{});throw new Error('invalid body');}
      buffer.set(value,length);length+=value.byteLength;
    }
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,length)));
  } finally { reader.releaseLock(); }
}
Deno.serve(async req=>{
  if(req.method==='OPTIONS') return new Response(null,{status:204,headers:cors});
  if(req.method!=='POST') return respond({ok:false,error:'validation_error'},405);
  try {
    const url=env('SUPABASE_URL'), anon=env('SUPABASE_ANON_KEY'), service=env('SUPABASE_SERVICE_ROLE_KEY');
    const auth=req.headers.get('authorization');
    if(!url||!anon||!service||!auth?.startsWith('Bearer ')) return failure('unauthorized');
    const who=await fetch(url+'/auth/v1/user',{headers:{apikey:anon,authorization:auth},signal:AbortSignal.timeout(8000)});
    if(!who.ok) return failure('unauthorized');
    const user=await who.json();
    if(!uuid(user.id)||user.is_anonymous||!user.email_confirmed_at) return failure('unauthorized');
    let body:Record<string,unknown>;
    try {
      const parsed=await boundedJson(req);
      if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)) return failure('validation_error');
      body=parsed as Record<string,unknown>;
    } catch { return failure('validation_error'); }
    if(!uuid(body.familyId)) return failure('validation_error');
    const resend=body.action==='resend';
    if(resend ? !uuid(body.invitationId)||Object.keys(body).length!==3 :
      body.action!=='issue'||typeof body.email!=='string'||body.email.length>254||Object.keys(body).length!==3)
      return failure('validation_error');
    const rpc=async(name:string,args:object)=>{
      const response=await fetch(url+'/rest/v1/rpc/'+name,{
        method:'POST',headers:{apikey:service,authorization:'Bearer '+service,'content-type':'application/json'},
        body:JSON.stringify(args),signal:AbortSignal.timeout(8000),
      });
      if(!response.ok) return {ok:false,error:'unavailable'};
      return await response.json();
    };
    const issued=await rpc('issue_guardian_invitation',{p_actor_auth_id:user.id,p_family_id:body.familyId,p_email:resend?null:body.email,p_invitation_id:resend?body.invitationId:null});
    if(!issued.ok) return failure(typeof issued.error==='string'?issued.error:'unavailable');
    const {invitation,token,attemptId}=issued.data;
    if(!uuid(invitation?.id)||!uuid(attemptId)||typeof token!=='string'||!/^[0-9a-f]{64}$/.test(token)||typeof invitation.email!=='string') return failure('unavailable');
    let sent=false;
    try { sent=await deliverInvite({to:invitation.email,token},env); } catch { /* generic failure; never log request or error detail */ }
    const recorded=await rpc('record_guardian_invitation_delivery',{p_invitation_id:invitation.id,p_attempt_id:attemptId,p_sent:sent});
    if(!recorded.ok) return failure('unavailable');
    return respond({ok:true,data:recorded.data}); // never return token or attemptId
  } catch { return failure('unavailable'); }
});
