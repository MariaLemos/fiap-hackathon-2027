const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createRequire}=require('node:module');
const ts=createRequire(path.join(__dirname,'../apps/web/package.json'))('typescript');
function load(relative, imports={}) {
  const source=fs.readFileSync(path.join(__dirname,'..',relative),'utf8');
  const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const exported={};
  vm.runInNewContext(compiled.outputText,{exports:exported,require:n=>{
    if(!(n in imports)) throw Error('Unexpected import '+n);
    return imports[n];
  },URL,AbortController,setTimeout,clearTimeout,Set,Date});
  return exported;
}
const config=load('packages/infrastructure/src/supabase-config.ts');
const accessCore=load('packages/core/src/application/family-access.ts');
const {createFamilyAccessUseCases}=load('packages/core/src/application/family-access-use-cases.ts',{'./family-access':accessCore});
const taskCore=load('packages/core/src/application/task-definition.ts');
const taskRpc=load('packages/infrastructure/src/task-definition-adapter.ts',{'@hackathon/core':taskCore});
const routineCore=load('packages/core/src/application/routine-read.ts',{'./task-definition':taskCore});
const routineRpc=load('packages/infrastructure/src/routine-read-adapter.ts',{'@hackathon/core':routineCore});
const guidedCore=load('packages/core/src/application/guided-task.ts',{'./task-definition':taskCore,'./routine-read':routineCore});
const guidedRpc=load('packages/infrastructure/src/guided-task-adapter.ts',{'@hackathon/core':guidedCore});
const groupCore=load('packages/core/src/application/task-group.ts',{'./task-definition':taskCore});
const groupRpc=load('packages/infrastructure/src/task-group-adapter.ts',{'@hackathon/core':groupCore});
const completionCore=load('packages/core/src/application/task-completion.ts',{'./guided-task':guidedCore});
const completionRpc=load('packages/infrastructure/src/task-completion-adapter.ts',{'@hackathon/core':{...guidedCore,...completionCore}});
const rewardCore=load('packages/core/src/application/reward.ts',{'./guided-task':guidedCore,'./task-definition':taskCore});
const rewardRpc=load('packages/infrastructure/src/reward-adapter.ts',{'@hackathon/core':{...guidedCore,...taskCore,...rewardCore}});
const schoolCore=load('packages/core/src/application/school-event.ts',{'./guided-task':guidedCore,'./task-definition':taskCore});
const schoolRpc=load('packages/infrastructure/src/school-event-adapter.ts',{'@hackathon/core':schoolCore});
const childId='00000000-0000-4000-8000-000000000001';
const familyId='00000000-0000-4000-8000-000000000002';
function adapter({session=null,reply={ok:true,data:{kind:'unpaired-child'}},storage,signoutError=null,accountVerifier}={}) {
  let current=session;
  let authCallback=()=>{};
  const calls=[];
  const auth={
    getSession:jest.fn(async()=>({data:{session:current},error:null})),
    onAuthStateChange:jest.fn(cb=>{authCallback=cb;return {data:{subscription:{unsubscribe:jest.fn()}}};}),
    signInAnonymously:jest.fn(async()=>{current={user:{is_anonymous:true}};return {data:{session:current},error:null};}),
    signInWithPassword:jest.fn(async()=>{current={user:{is_anonymous:false}};return {data:{session:current},error:null};}),
    signUp:jest.fn(async()=>({data:{session:null},error:null})),
    signOut:jest.fn(async()=>{if(!signoutError){current=null;authCallback('SIGNED_OUT');}return {error:signoutError};})
  };
  const rpc=jest.fn((name,args)=>{calls.push([name,args]);return {abortSignal:jest.fn(async()=>({data:typeof reply==='function'?await reply(name,args):reply,error:null,status:200}))};});
  const functions={invoke:jest.fn(async()=>({data:{ok:false,error:'unavailable'},error:null}))};
  const createClient=jest.fn((_url,_key,opts)=>opts.auth.storageKey.includes('.invite-account.')?{auth:accountVerifier}:{auth,rpc,functions});
  const {createFamilyAccessPort}=load('packages/infrastructure/src/family-access-adapter.ts',{
    '@hackathon/core':accessCore,'@supabase/supabase-js':{createClient},'./supabase-config':config,'./task-definition-adapter':taskRpc,'./routine-read-adapter':routineRpc,'./guided-task-adapter':guidedRpc,'./task-group-adapter':groupRpc,'./task-completion-adapter':completionRpc,'./reward-adapter':rewardRpc,'./school-event-adapter':schoolRpc
  });
  return {port:createFamilyAccessPort('http://127.0.0.1:54321','sb_publishable_synthetic',storage),createFamilyAccessPort, createClient,auth,calls,rpc,functions,emitAuth:(event,next)=>{current=next;authCallback(event,next);}};
}
test('core validates inputs without SDK and preserves password whitespace',async()=>{
  const calls=[];
  const port={createChild:jest.fn(async input=>{calls.push(input);return {ok:true,data:{id:childId}};}),
    signUpGuardian:jest.fn(async input=>{calls.push(input);return {ok:true,data:{confirmationRequired:true}};}),
    pairChildDevice:jest.fn(async()=>({ok:false,error:'invalid_code'}))};
  const use=createFamilyAccessUseCases(port);
  expect(await use.createChild({familyId:'not-a-uuid',displayName:'A'})).toEqual({ok:false,error:'validation_error'});
  expect(port.createChild).not.toHaveBeenCalled();
  await use.createChild({familyId,displayName:' A '});
  await use.signUpGuardian({email:' a@example.com ',password:' abcdef '});
  expect(calls).toEqual([{familyId,displayName:'A'},{email:'a@example.com',password:' abcdef '}]);
  await use.pairChildDevice({code:'bad'});
  expect(port.pairChildDevice).toHaveBeenCalledWith({code:'bad'});
});
test('missing config is controlled, does not create client',async()=>{
  const a=adapter();
  a.createClient.mockClear();
  const p=a.createFamilyAccessPort(undefined,undefined);
  expect(await p.getContext()).toEqual({ok:false,error:'unavailable'});
  expect(a.createClient).not.toHaveBeenCalled();
});
test('defaults to no persistence and never starts anonymous access from adult session',async()=>{
  const a=adapter({session:{user:{is_anonymous:false}}});
  expect(a.createClient.mock.calls[0][2].auth.persistSession).toBe(false);
  expect(await a.port.pairChildDevice({code:'12345678'})).toEqual({ok:false,error:'unauthorized'});
  expect(a.auth.signInAnonymously).not.toHaveBeenCalled();
  expect(a.rpc).not.toHaveBeenCalled();
});
test('pairing uses anonymous Auth and server context only',async()=>{
  const result={kind:'child',profile:{id:childId,displayName:'Fixture',avatarKey:null},family:{id:familyId,name:'Fixture family'}};
  const a=adapter({reply:(name)=>name==='access_context'?{ok:true,data:{kind:'unpaired-child'}}:{ok:true,data:result}});
  expect(await a.port.pairChildDevice({code:'12345678',deviceLabel:'Fixture'})).toEqual({ok:true,data:result});
  expect(a.auth.signInAnonymously).toHaveBeenCalledTimes(1);
  expect(a.calls).toEqual([['access_context',{}],['pair_child_device',{p_code:'12345678',p_device_label:'Fixture'}]]);
});
test('malformed or unexpected server results never become success',async()=>{
  const a=adapter({reply:{ok:true,data:{kind:'guardian',profile:{id:'invalid'},families:[]}},session:{user:{is_anonymous:false}}});
  expect(await a.port.getContext()).toEqual({ok:false,error:'unavailable'});
});
test('revocation clears session with injected storage and does not reuse identity',async()=>{
  const storage={getItem:jest.fn(async()=>null),setItem:jest.fn(async()=>{}),removeItem:jest.fn(async()=>{})};
  const a=adapter({storage,session:{user:{is_anonymous:true}},reply:{ok:true,data:{kind:'revoked'}}});
  expect(await a.port.getContext()).toEqual({ok:true,data:{kind:'revoked'}});
  expect(a.auth.signOut).toHaveBeenCalledWith({scope:'local'});
  expect(storage.removeItem).toHaveBeenCalled();
  expect(await a.port.getContext()).toEqual({ok:true,data:{kind:'revoked'}});
  expect(a.rpc).toHaveBeenCalledTimes(1);
  expect(await a.port.signOut()).toEqual({ok:true,data:null});
  expect(await a.port.getContext()).toEqual({ok:true,data:{kind:'signed-out'}});
});
test('logout failure still deletes injected storage and blocks stale access',async()=>{
  const storage={getItem:jest.fn(async()=>null),setItem:jest.fn(async()=>{}),removeItem:jest.fn(async()=>{})};
  const a=adapter({storage,session:{user:{is_anonymous:true}},signoutError:{message:'private details'}});
  expect(await a.port.signOut()).toEqual({ok:false,error:'unavailable'});
  expect(storage.removeItem).toHaveBeenCalled();
  expect(await a.port.getContext()).toEqual({ok:false,error:'unauthorized'});
});

test('no premature identity notification or rejected login notification',async()=>{
  const a=adapter({reply:{ok:true,data:{kind:'unbound-guardian'}}});
  const listener=jest.fn();
  const unsubscribe=a.port.subscribeIdentityChange(listener);
  a.auth.signInWithPassword.mockResolvedValueOnce({error:{code:'invalid_credentials'}});
  const rejected=a.port.loginGuardian({email:'fixture@example.com',password:'synthetic'});
  expect(listener).not.toHaveBeenCalled();
  expect(await rejected).toEqual({ok:false,error:'unauthorized'});
  expect(listener).not.toHaveBeenCalled();
  const accepted=a.port.loginGuardian({email:'fixture@example.com',password:'synthetic'});
  expect(listener).not.toHaveBeenCalled();
  expect(await accepted).toEqual({ok:true,data:{kind:'unbound-guardian'}});
  expect(listener).toHaveBeenCalledTimes(1);
  unsubscribe();
});
test('late RPC is discarded after logout begins',async()=>{
  let resolveReply;
  const a=adapter({session:{user:{is_anonymous:false}},reply:()=>new Promise(resolve=>{resolveReply=resolve;})});
  const pending=a.port.createChild({familyId,displayName:'Fixture'});
  expect(a.rpc).toHaveBeenCalledTimes(1);
  const leaving=a.port.signOut();
  resolveReply({ok:true,data:{id:childId,displayName:'Fixture',avatarKey:null}});
  expect(await pending).toEqual({ok:false,error:'invalid_state'});
  expect(await leaving).toEqual({ok:true,data:null});
});
test('revoked marker persists without old token and fresh anonymous identity can re-pair',async()=>{
  let first=true;
  const result={kind:'child',profile:{id:childId,displayName:'Fixture',avatarKey:null},family:{id:familyId,name:'Fixture family'}};
  const a=adapter({session:{user:{is_anonymous:true}},reply:name=>{
    if(name==='pair_child_device') return {ok:true,data:result};
    if(first){first=false;return {ok:true,data:{kind:'revoked'}};}
    return {ok:true,data:{kind:'unpaired-child'}};
  }});
  expect(await a.port.getContext()).toEqual({ok:true,data:{kind:'revoked'}});
  expect(await a.port.getContext()).toEqual({ok:true,data:{kind:'revoked'}});
  expect(a.rpc).toHaveBeenCalledTimes(1);
  expect(await a.port.pairChildDevice({code:'12345678'})).toEqual({ok:true,data:result});
  expect(a.auth.signInAnonymously).toHaveBeenCalledTimes(1);
});


test('tab-specific SDK keys isolate BroadcastChannel and preserve scope across reload',async()=>{
  const storage={getItem:jest.fn(async()=>null),setItem:jest.fn(async()=>{}),removeItem:jest.fn(async()=>{})};
  const a=adapter({storage});
  const url='http://127.0.0.1:54321',key='sb_publishable_synthetic';
  const tabA='11111111-1111-4111-8111-111111111111',tabB='22222222-2222-4222-8222-222222222222';
  a.createClient.mockClear();
  a.createFamilyAccessPort(url,key,storage,tabA);
  a.createFamilyAccessPort(url,key,storage,tabB);
  a.createFamilyAccessPort(url,key,storage,tabA);
  a.createFamilyAccessPort(url,key,storage);
  const names=a.createClient.mock.calls.map(call=>call[2].auth.storageKey);
  // The pinned SDK uses this exact storageKey as its BroadcastChannel name.
  expect(names[0]).not.toBe(names[1]);
  expect(names[0]).toBe(names[2]);
  expect(names[0]).toBe(names[3]+'.'+tabA);
  expect(names[1]).toBe(names[3]+'.'+tabB);
  a.createClient.mockClear();
  expect(await a.createFamilyAccessPort(url,key,storage,'invalid-scope').getContext()).toEqual({ok:false,error:'unavailable'});
  expect(a.createClient).not.toHaveBeenCalled();
});

test('B05 invitation Edge response has no raw token and scope isolation',async()=>{
  const a=adapter({session:{user:{is_anonymous:false}}});
  const summary={id:childId,email:'fixture@example.com',createdAt:'2026-12-28',expiresAt:'2026-12-30',status:'pending',delivery:'sent'};
  a.functions.invoke.mockResolvedValueOnce({data:{ok:true,data:summary},error:null});
  expect(await a.port.issueGuardianInvite({familyId,email:'fixture@example.com'})).toEqual({ok:true,data:summary});
  expect(a.functions.invoke).toHaveBeenCalledWith('guardian-invite',{body:{action:'issue',familyId,email:'fixture@example.com'}});
});
test('B05 failed invitation after explicit login clears temporary adult credentials',async()=>{
  const a=adapter({reply:{ok:false,error:'invalid_code'}});
  const result=await a.port.acceptGuardianInvite({token:'a'.repeat(64),displayName:'Fixture',credentials:{email:'fixture@example.com',password:'synthetic'}});
  expect(result).toEqual({ok:false,error:'invalid_code'});
  expect(a.auth.signInWithPassword).toHaveBeenCalledTimes(1);
  expect(a.auth.signOut).toHaveBeenCalledWith({scope:'local'});
  expect(await a.port.getContext()).toEqual({ok:true,data:{kind:'signed-out'}});
});
test('B05 differentiates authentication failure before any acceptance RPC',async()=>{
  for(const [error,expected] of [[{code:'invalid_credentials'},'invalid_credentials'],[{code:'email_not_confirmed'},'email_confirmation_required'],[{status:429},'rate_limited'],[{status:0},'unavailable'],[{status:503},'unavailable']]){
    const a=adapter();a.auth.signInWithPassword.mockResolvedValueOnce({error});
    expect(await a.port.acceptGuardianInvite({token:'a'.repeat(64),displayName:'Fixture',credentials:{email:'fixture@example.com',password:'synthetic'}})).toEqual({ok:false,error:expected});
    expect(a.rpc).not.toHaveBeenCalled();expect(a.auth.signOut).not.toHaveBeenCalled();
  }
});
test('B05 does not switch an authenticated session even when stale form supplies credentials',async()=>{
  const a=adapter({session:{user:{is_anonymous:false}}});
  expect(await a.port.acceptGuardianInvite({token:'a'.repeat(64),displayName:'Fixture',credentials:{email:'fixture@example.com',password:'synthetic'}})).toEqual({ok:false,error:'invalid_state'});
  expect(a.auth.signInWithPassword).not.toHaveBeenCalled();expect(a.rpc).not.toHaveBeenCalled();expect(a.auth.signOut).not.toHaveBeenCalled();
});
test('B05 a failed explicit account switch stays blocked and never accepts an invite',async()=>{
  const a=adapter({session:{user:{is_anonymous:false}},signoutError:{message:'fixture only'}});
  expect(await a.port.signOut()).toEqual({ok:false,error:'unavailable'});
  expect(await a.port.acceptGuardianInvite({token:'a'.repeat(64),displayName:'Fixture',credentials:{email:'fixture@example.com',password:'synthetic'}})).toEqual({ok:false,error:'unauthorized'});
  expect(a.auth.signInWithPassword).not.toHaveBeenCalled();expect(a.rpc).not.toHaveBeenCalled();
});
test('B05 manual uppercase hex is normalized without changing an existing identity',async()=>{
  const a=adapter({session:{user:{is_anonymous:false}},reply:{ok:false,error:'invalid_code'}});
  expect(await a.port.acceptGuardianInvite({token:'AB'.repeat(32),displayName:'Fixture'})).toEqual({ok:false,error:'invalid_code'});
  expect(a.calls).toEqual([['accept_guardian_invitation',{p_token:'ab'.repeat(32),p_display_name:'Fixture'}]]);expect(a.auth.signOut).not.toHaveBeenCalled();
});
test('B05 active guardian family membership change retires scope on revalidation',async()=>{
  const ctx={kind:'guardian',profile:{id:childId,displayName:'Fixture'},families:[{id:familyId,name:'Family',timezone:'UTC',children:[]}]};
  let current=ctx;
  const a=adapter({session:{user:{is_anonymous:false}},reply:()=>({ok:true,data:current})});
  const observer=jest.fn();a.port.subscribeIdentityChange(observer);
  expect((await a.port.getContext()).ok).toBe(true);
  current={...ctx,families:[...ctx.families,{id:'00000000-0000-4000-8000-000000000003',name:'Other',timezone:'UTC',children:[]}]};
  expect((await a.port.getContext()).ok).toBe(true);
  expect(observer).toHaveBeenCalledTimes(1);
});

const inviteGuardianContext=(families)=>({kind:'guardian',profile:{id:childId,displayName:'Fixture'},families});
const inviteFamily={id:familyId,name:'Family',timezone:'UTC',children:[]};
const invitedFamily={id:'00000000-0000-4000-8000-000000000003',name:'Joined',timezone:'UTC',children:[]};
test('B05 context polling waits for existing guardian invitation acceptance',async()=>{
  const initial=inviteGuardianContext([inviteFamily]), joined=inviteGuardianContext([inviteFamily,invitedFamily]);
  let current=initial,finishAccept,acceptStarted;
  const started=new Promise(resolve=>{acceptStarted=resolve;});
  const a=adapter({session:{user:{is_anonymous:false}},reply:name=>{
    if(name==='accept_guardian_invitation') return new Promise(resolve=>{finishAccept=resolve;acceptStarted();});
    return {ok:true,data:current};
  }});
  expect(await a.port.getContext()).toEqual({ok:true,data:initial});
  const acceptance=a.port.acceptGuardianInvite({token:'a'.repeat(64),displayName:'Fixture'});
  await started;
  let pollCompleted=false;
  const poll=a.port.getContext().then(value=>{pollCompleted=true;return value;});
  await Promise.resolve();
  expect(pollCompleted).toBe(false);
  expect(a.calls.filter(([name])=>name==='access_context')).toHaveLength(1);
  // Other protected calls still fail closed during identity transition.
  expect(await a.port.createChild({familyId,displayName:'Fixture'})).toEqual({ok:false,error:'invalid_state'});
  current=joined;finishAccept({ok:true,data:joined});
  expect(await acceptance).toEqual({ok:true,data:joined});
  expect(await poll).toEqual({ok:true,data:joined});
});
test('B05 context response begun before acceptance cannot restore old family scope',async()=>{
  const initial=inviteGuardianContext([inviteFamily]), joined=inviteGuardianContext([inviteFamily,invitedFamily]);
  let finishOld,oldStarted,first=true;
  const started=new Promise(resolve=>{oldStarted=resolve;});
  const a=adapter({session:{user:{is_anonymous:false}},reply:name=>{
    if(name==='accept_guardian_invitation')return {ok:true,data:joined};
    if(first){first=false;return new Promise(resolve=>{finishOld=resolve;oldStarted();});}
    return {ok:true,data:joined};
  }});
  const prior=a.port.getContext();await started;
  expect(await a.port.acceptGuardianInvite({token:'b'.repeat(64),displayName:'Fixture'})).toEqual({ok:true,data:joined});
  finishOld({ok:true,data:initial});
  expect(await prior).toEqual({ok:true,data:joined});
});
test('B05 stable server invalid_state is not hidden or retried by context revalidation',async()=>{
  const a=adapter({session:{user:{is_anonymous:false}},reply:{ok:false,error:'invalid_state'}});
  expect(await a.port.getContext()).toEqual({ok:false,error:'invalid_state'});
  expect(a.rpc).toHaveBeenCalledTimes(1);
});

test('SDK restore SIGNED_IN before INITIAL_SESSION is not an identity transition',async()=>{
 const session={user:{id:childId,is_anonymous:true}};
 const context={kind:'child',profile:{id:childId,displayName:'Fixture',avatarKey:null},family:{id:familyId,name:'Fixture family'}};
 const a=adapter({session,reply:{ok:true,data:context}}),listener=jest.fn();
 a.port.subscribeIdentityChange(listener);
 // Pinned SDK 2.121.0 initialize() flushes recovered SIGNED_IN before
 // its onAuthStateChange INITIAL_SESSION callback.
 let resolve; a.auth.getSession.mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));
 const recovering=a.port.getContext();
 a.emitAuth('SIGNED_IN',session);
 a.emitAuth('INITIAL_SESSION',session);
 resolve({data:{session},error:null});
 expect(await recovering).toEqual({ok:true,data:context});
 expect(listener).not.toHaveBeenCalled();
 a.emitAuth('SIGNED_IN',session);a.emitAuth('TOKEN_REFRESHED',session);
 expect(listener).not.toHaveBeenCalled();
 a.emitAuth('SIGNED_IN',{user:{id:familyId,is_anonymous:true}});
 expect(listener).toHaveBeenCalledTimes(1);
 a.emitAuth('SIGNED_OUT',null);expect(listener).toHaveBeenCalledTimes(2);
 expect(await a.port.getContext()).toEqual({ok:true,data:{kind:'signed-out'}});
});
test('getContext establishes a baseline even if initial auth callback arrives late',async()=>{
 const session={user:{id:childId,is_anonymous:true}};
 const a=adapter({session}),listener=jest.fn();
 a.port.subscribeIdentityChange(listener);expect((await a.port.getContext()).ok).toBe(true);
 a.emitAuth('SIGNED_IN',session);expect(listener).not.toHaveBeenCalled();
 a.emitAuth('SIGNED_IN',{user:{id:familyId,is_anonymous:true}});expect(listener).toHaveBeenCalledTimes(1);
});
test('real logout before INITIAL_SESSION still retires access',()=>{
 const a=adapter({session:{user:{id:childId,is_anonymous:true}}}),listener=jest.fn();
 a.port.subscribeIdentityChange(listener);a.emitAuth('SIGNED_OUT',null);
 expect(listener).toHaveBeenCalledTimes(1);
});

test('child avatar catalog guards input and preserves legacy create RPC',async()=>{
  expect(accessCore.CHILD_AVATAR_KEYS).toEqual(['star','heart','book','sports','sleep','cat','butterfly','crown']);
  const reply=(_name,args)=>({ok:true,data:{id:childId,displayName:args.p_display_name,avatarKey:args.p_avatar_key??null}});
  const a=adapter({session:{user:{is_anonymous:false}},reply});
  const use=createFamilyAccessUseCases(a.port);
  expect(await use.createChild({familyId,displayName:' Criança '})).toEqual({ok:true,data:{id:childId,displayName:'Criança',avatarKey:null}});
  expect(a.calls.at(-1)).toEqual(['create_child',{p_family_id:familyId,p_display_name:'Criança'}]);
  for(const key of accessCore.CHILD_AVATAR_KEYS){
    expect(await use.createChild({familyId,displayName:'Criança',avatarKey:key})).toEqual({ok:true,data:{id:childId,displayName:'Criança',avatarKey:key}});
    expect(a.calls.at(-1)).toEqual(['create_child',{p_family_id:familyId,p_display_name:'Criança',p_avatar_key:key}]);
  }
  expect(await use.createChild({familyId,displayName:'Criança',avatarKey:null})).toEqual({ok:true,data:{id:childId,displayName:'Criança',avatarKey:null}});
  expect(a.calls.at(-1)).toEqual(['create_child',{p_family_id:familyId,p_display_name:'Criança',p_avatar_key:null}]);
  const count=a.calls.length;
  for(const key of ['https://example.com/avatar','STAR',' star ','',123,{}]){
    expect(await use.createChild({familyId,displayName:'Criança',avatarKey:key})).toEqual({ok:false,error:'validation_error'});
    expect(await a.port.createChild({familyId,displayName:'Criança',avatarKey:key})).toEqual({ok:false,error:'validation_error'});
  }
  expect(a.calls).toHaveLength(count);
});

test('group choice compare-and-swap and own preference share the same RPC session',async()=>{
 const session={user:{is_anonymous:true}};
 const result={id:childId,title:'Escolha',mode:'choose_one',scheduledDate:'2026-12-29',scheduledTime:null,dayPeriod:'morning',
  selectedItemId:familyId,items:[
   {id:familyId,taskId:'00000000-0000-4000-8000-000000000003',title:'Ler',category:'routine',iconKey:'book',durationMinutes:2,position:1,occurrenceId:childId,status:'pending'},
   {id:'00000000-0000-4000-8000-000000000004',taskId:'00000000-0000-4000-8000-000000000005',title:'Desenhar',category:'routine',iconKey:'star',durationMinutes:null,position:2,occurrenceId:null,status:null},
   {id:'00000000-0000-4000-8000-000000000006',taskId:'00000000-0000-4000-8000-000000000007',title:'Arrumar',category:'home',iconKey:'home',durationMinutes:3,position:3,occurrenceId:null,status:null}
  ]};
 const {port,calls,createClient}=adapter({session,reply:(name)=>name==='choose_my_group_item'?{ok:true,data:result}:{ok:false,error:'forbidden'}});
 const use=groupCore.createTaskGroupUseCases(port);
 expect(await use.chooseMyGroupItem({groupOccurrenceId:childId,itemId:familyId,expectedSelectedItemId:null})).toEqual({ok:true,data:result});
 expect(calls).toContainEqual(['choose_my_group_item',{p_group_occurrence_id:childId,p_item_id:familyId,p_expected_selected_item_id:null}]);
 expect(await use.chooseMyGroupItem({groupOccurrenceId:childId,itemId:familyId,expectedSelectedItemId:'invalid'})).toEqual({ok:false,error:'validation_error'});
 expect(await use.getMyTaskOverlapPreference()).toEqual({ok:false,error:'forbidden'});
 expect(await use.setMyTaskOverlapPreference({allowOverlap:false})).toEqual({ok:false,error:'forbidden'});
 expect(createClient).toHaveBeenCalledTimes(1);
});

test('reorder decoder preserves historical cancelled position collisions without accepting active duplicates',async()=>{
 const fixtureId=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const item=(n,position,status)=>({id:fixtureId(n),taskId:fixtureId(n+10),title:'Atividade '+n,category:'routine',iconKey:'book',
  durationMinutes:null,position,occurrenceId:fixtureId(n+20),status});
 const items=[item(1,1,'cancelled'),item(2,1,'pending'),item(3,3,'pending')];
 const group={id:fixtureId(40),title:'Ordem',mode:'reorder',scheduledDate:'2026-12-31',scheduledTime:null,dayPeriod:'morning',selectedItemId:null,items};
 const response={localDate:'2026-12-31',timezone:'America/Sao_Paulo',groups:[group]};
 let current=group;
 const {port,calls}=adapter({session:{user:{is_anonymous:true}},reply:name=>({ok:true,data:name==='get_my_choices'?{...response,groups:[current]}:current})});
 expect(await port.getMyChoices()).toEqual({ok:true,data:response});
 expect(await port.reorderMyGroup({groupOccurrenceId:group.id,orderedItemIds:[items[1].id,items[2].id]})).toEqual({ok:true,data:group});
 expect(calls).toContainEqual(['reorder_my_group',{p_group_occurrence_id:group.id,p_ordered_item_ids:[items[1].id,items[2].id]}]);
 for(const invalid of [
  [{...items[0],status:'pending'},items[1],items[2]],
  [items[0],items[1],{...items[2],position:1}],
  [items[0],items[1],{...items[2],position:0}],
  [items[0],items[1],{...items[2],position:1.5}],
  [items[0],items[1],{...items[2],occurrenceId:null,status:null}],
  [items[0],items[1],{...items[2],status:'unknown'}],
  [items[0],items[1],{...items[2],occurrenceId:items[1].occurrenceId}],
  [items[2],items[0],items[1]]
 ]){
  current={...group,items:invalid};
  expect(await port.getMyChoices()).toEqual({ok:false,error:'unavailable'});
 }
});

test('choose-one decoder accepts historical selected cancellation, not hidden or extra materialization',async()=>{
 const fixtureId=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const item=(n)=>({id:fixtureId(n),taskId:fixtureId(n+10),title:'Opção '+n,category:'routine',iconKey:'book',
  durationMinutes:null,position:n,occurrenceId:null,status:null});
 const items=[{...item(1),occurrenceId:fixtureId(21),status:'cancelled'},item(2),item(3)];
 const group={id:fixtureId(40),title:'Escolha',mode:'choose_one',scheduledDate:'2026-12-31',scheduledTime:null,dayPeriod:'morning',selectedItemId:items[0].id,items};
 const response={localDate:'2026-12-31',timezone:'America/Sao_Paulo',groups:[group]};
 let current=group;
 const {port}=adapter({session:{user:{is_anonymous:true}},reply:()=>({ok:true,data:{...response,groups:[current]}})});
 expect(await port.getMyChoices()).toEqual({ok:true,data:response});
 const unavailable={...item(2),occurrenceId:fixtureId(22),status:'cancelled'};
 current={...group,items:[{...items[0],status:'pending'},unavailable,item(3)]};
 expect(await port.getMyChoices()).toEqual({ok:true,data:{...response,groups:[current]}});
 current={...group,selectedItemId:null,items:[item(1),unavailable,item(3)]};
 expect(await port.getMyChoices()).toEqual({ok:true,data:{...response,groups:[current]}});
 current={...group,items:[item(1),item(2),item(3)]};
 expect(await port.getMyChoices()).toEqual({ok:false,error:'unavailable'});
 current={...group,items:[items[0],{...item(2),occurrenceId:fixtureId(22),status:'pending'},item(3)]};
 expect(await port.getMyChoices()).toEqual({ok:false,error:'unavailable'});
});

test('completion wallet is bound to requested child and fail-closed after revocation',async()=>{
 const a=adapter({session:{user:{is_anonymous:true}},reply:(name)=>name==='get_points_wallet'
   ?{ok:true,data:{childId,balance:'7'}}:{ok:true,data:{kind:'revoked'}}});
 expect(await a.port.getPointsWallet({childId})).toEqual({ok:true,data:{childId,balance:'7'}});
 expect(a.calls.at(-1)).toEqual(['get_points_wallet',{p_child_id:childId}]);
 expect(await a.port.getContext()).toEqual({ok:true,data:{kind:'revoked'}});
 expect(await a.port.getPointsWallet({childId})).toEqual({ok:false,error:'unauthorized'});
 expect(await a.createFamilyAccessPort(undefined,undefined).getPointsWallet({childId})).toEqual({ok:false,error:'unavailable'});
});

test('B05 unbound account label comes from verified own Auth user, never cached email',async()=>{
 const session={access_token:'fixture-current',user:{id:childId,is_anonymous:false,email:'cached-wrong@example.com'}};
 const accountVerifier={getUser:jest.fn(async()=>({data:{user:{id:childId,email:'verified@example.com',is_anonymous:false,email_confirmed_at:'2027-01-01T00:00:00Z'}},error:null})),dispose:jest.fn()};
 const a=adapter({session,accountVerifier,reply:{ok:true,data:{kind:'unbound-guardian'}}});
 expect(await a.port.getContext()).toEqual({ok:true,data:{kind:'unbound-guardian',accountEmail:'verified@example.com'}});
 expect(accountVerifier.getUser).toHaveBeenCalledWith('fixture-current');expect(accountVerifier.dispose).toHaveBeenCalledTimes(1);
 expect(a.createClient.mock.calls[1][2].auth).toMatchObject({persistSession:false,autoRefreshToken:false,detectSessionInUrl:false});
 expect(a.auth.signOut).not.toHaveBeenCalled();expect(a.auth.signInWithPassword).not.toHaveBeenCalled();
});
test('B05 optional account label fails closed without changing current authorized context',async()=>{
 const session={access_token:'fixture-current',user:{id:childId,is_anonymous:false,email:'cached-wrong@example.com'}};
 for(const result of [
  {data:{user:{id:familyId,email:'other@example.com',is_anonymous:false,email_confirmed_at:'2027-01-01T00:00:00Z'}},error:null},
  {data:{user:{id:childId,email:'unverified@example.com',is_anonymous:false,email_confirmed_at:null}},error:null},
  {data:{user:null},error:{status:503}}
 ]){
  const accountVerifier={getUser:jest.fn(async()=>result),dispose:jest.fn()};
  const a=adapter({session,accountVerifier,reply:{ok:true,data:{kind:'unbound-guardian',accountEmail:'unverified-envelope@example.com'}}});
  expect(await a.port.getContext()).toEqual({ok:true,data:{kind:'unbound-guardian'}});
  expect(a.auth.signOut).not.toHaveBeenCalled();expect(a.auth.signInWithPassword).not.toHaveBeenCalled();
 }
});
test.each([
 ['verified fresh label',{data:{user:{id:familyId,email:'new@example.com',is_anonymous:false,email_confirmed_at:'2027-01-01T00:00:00Z'}},error:null},{kind:'unbound-guardian',accountEmail:'new@example.com'}],
 ['unavailable fresh label',{data:{user:null},error:{status:503}},{kind:'unbound-guardian'}]
])('B05 stale unbound verification is discarded and retries current identity: %s',async(_name,freshReply,expected)=>{
 const session={access_token:'fixture-current',user:{id:childId,is_anonymous:false}};
 let resolve,started;
 const entered=new Promise(ok=>{started=ok;});
 const accountVerifier={getUser:jest.fn()
  .mockImplementationOnce(()=>{started();return new Promise(ok=>{resolve=ok;});})
  .mockResolvedValueOnce(freshReply),dispose:jest.fn()};
 const a=adapter({session,accountVerifier,reply:{ok:true,data:{kind:'unbound-guardian'}}});
 const pending=a.port.getContext();await entered;
 a.emitAuth('SIGNED_IN',{access_token:'fixture-other',user:{id:familyId,is_anonymous:false}});
 resolve({data:{user:{id:childId,email:'old@example.com',is_anonymous:false,email_confirmed_at:'2027-01-01T00:00:00Z'}},error:null});
 // The public reader discards the retired generation and retries the actual current session.
 expect(await pending).toEqual({ok:true,data:expected});
 expect(a.calls).toEqual([['access_context',{}],['access_context',{}]]);
 expect(accountVerifier.getUser.mock.calls).toEqual([['fixture-current'],['fixture-other']]);
 expect(accountVerifier.dispose).toHaveBeenCalledTimes(2);
 expect(a.auth.signOut).not.toHaveBeenCalled();expect(a.auth.signInWithPassword).not.toHaveBeenCalled();
});
test('B05 optional account label times out without primary signout',async()=>{
 jest.useFakeTimers();
 try{
  const session={access_token:'fixture-current',user:{id:childId,is_anonymous:false}};
  const accountVerifier={getUser:jest.fn(()=>new Promise(()=>{})),dispose:jest.fn()};
  const a=adapter({session,accountVerifier,reply:{ok:true,data:{kind:'unbound-guardian'}}});
  const pending=a.port.getContext();await jest.advanceTimersByTimeAsync(3000);
  expect(await pending).toEqual({ok:true,data:{kind:'unbound-guardian'}});
  expect(accountVerifier.dispose).toHaveBeenCalledTimes(1);expect(a.auth.signOut).not.toHaveBeenCalled();
 }finally{jest.useRealTimers();}
});

test.each([[2100,4000],[3900,4000],[4100,4100]])('B05 optional account verification uses only the remaining authorization budget: domain %ims',async(domainMs,totalMs)=>{
 jest.useFakeTimers();
 try{
  const startedAt=Date.now();
  const session={access_token:'fixture-current',user:{id:childId,is_anonymous:false}};
  const accountVerifier={getUser:jest.fn(()=>new Promise(()=>{})),dispose:jest.fn()};
  const a=adapter({session,accountVerifier,reply:()=>new Promise(resolve=>setTimeout(()=>resolve({ok:true,data:{kind:'unbound-guardian'}}),domainMs))});
  let completedAt;const pending=a.port.getContext().then(result=>{completedAt=Date.now();return result;});await jest.advanceTimersByTimeAsync(totalMs);
  expect(completedAt-startedAt).toBe(totalMs);
  expect(await pending).toEqual({ok:true,data:{kind:'unbound-guardian'}});
  expect(accountVerifier.getUser).toHaveBeenCalledTimes(domainMs<4000?1:0);
  expect(accountVerifier.dispose).toHaveBeenCalledTimes(domainMs<4000?1:0);
  expect(a.auth.signOut).not.toHaveBeenCalled();
 }finally{jest.useRealTimers();}
});
test('B05 generation retry shares the original optional account verification deadline',async()=>{
 jest.useFakeTimers();
 try{
  const startedAt=Date.now();
  const session={access_token:'fixture-current',user:{id:childId,is_anonymous:false}};
  const oldUser={id:childId,email:'old@example.com',is_anonymous:false,email_confirmed_at:'2027-01-01T00:00:00Z'};
  const accountVerifier={getUser:jest.fn().mockImplementationOnce(()=>new Promise(resolve=>setTimeout(()=>resolve({data:{user:oldUser},error:null}),2200))).mockImplementationOnce(()=>new Promise(()=>{})),dispose:jest.fn()};
  let domains=0;
  const a=adapter({session,accountVerifier,reply:()=>new Promise(resolve=>setTimeout(()=>resolve({ok:true,data:{kind:'unbound-guardian'}}),++domains===1?1000:500))});
  let completedAt;const pending=a.port.getContext().then(result=>{completedAt=Date.now();return result;});await jest.advanceTimersByTimeAsync(1000);
  expect(accountVerifier.getUser).toHaveBeenCalledWith('fixture-current');
  a.emitAuth('SIGNED_IN',{access_token:'fixture-other',user:{id:familyId,is_anonymous:false}});
  await jest.advanceTimersByTimeAsync(3000);
  expect(completedAt-startedAt).toBe(4000);
  expect(await pending).toEqual({ok:true,data:{kind:'unbound-guardian'}});
  expect(accountVerifier.getUser.mock.calls).toEqual([['fixture-current'],['fixture-other']]);
  expect(accountVerifier.dispose).toHaveBeenCalledTimes(2);
  expect(a.auth.signOut).not.toHaveBeenCalled();
 }finally{jest.useRealTimers();}
});
