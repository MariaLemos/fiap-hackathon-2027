import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deliverInvite } from '../supabase/functions/guardian-invite/delivery.ts';
import { takeInviteCode } from '../apps/web/app/convite/invite-fragment.ts';

// All identities, codes, credentials and network responses in this suite are
// synthetic. Every test injects a request function or a closed routing stub.
const recipient = 'guardian-test@example.com';
const sender = 'crescedia-test@example.com';
const inviteCode = 'ab'.repeat(32);
const fixtureCredential = ['fixture', 'not', 'a', 'credential'].join('-');
const subject = 'Convite para CresceDia';
const expectedBody = 'Você recebeu um convite de responsável para CresceDia. Entre com seu e-mail confirmado e informe este código de convite: ' + inviteCode +
  '\nO código é pessoal, temporário e de uso único. Não compartilhe.';
const configured = {
  CRESCEDIA_INVITE_TRANSPORT: 'brevo',
  CRESCEDIA_BREVO_DELIVERY_ENABLED: 'true',
  BREVO_API_KEY: fixtureCredential,
  BREVO_SENDER_EMAIL: sender,
};
const mail = { to: recipient, token: inviteCode };
const env = values => name => values[name];

function captureConsole(t) {
  const logs = [];
  for (const method of ['log', 'info', 'warn', 'error']) {
    t.mock.method(console, method, (...args) => logs.push(args.map(String).join(' ')));
  }
  return logs;
}

function forbidNetwork(t) {
  t.mock.method(globalThis, 'fetch', () => {
    assert.fail('Unexpected real network call');
  });
}

function assertPrivateLogs(logs) {
  const combined = logs.join('\n');
  for (const value of [fixtureCredential, inviteCode, recipient, sender, 'synthetic-response-detail']) {
    assert.equal(combined.includes(value), false, 'Synthetic private detail must not be logged');
  }
}

function assertBrevoRequest(url, options, fragmentEnabled=false) {
  assert.equal(url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(options.method, 'POST');
  assert.deepEqual(options.headers, { 'content-type': 'application/json', 'api-key': fixtureCredential });
  assert.ok(options.signal instanceof AbortSignal);
  assert.equal(options.signal.aborted, false);
  assert.deepEqual(JSON.parse(options.body), {
    sender: { name: 'CresceDia', email: sender },
    to: [{ email: recipient }],
    subject,
    textContent: expectedBody + '\nAbra seu convite: https://crescedia-demo.vercel.app/convite' + (fragmentEnabled?'#invite='+inviteCode:'') + '\nSe o código não for preenchido, copie o código completo acima.',
  });
  assert.equal(options.body.includes(fixtureCredential), false, 'Provider credential belongs only in its header');
}

test('Brevo requires an explicit mode, exact enable flag, key and sender; never sends a partial configuration', async t => {
  forbidNetwork(t);
  const logs = captureConsole(t);
  const variants = [
    {}, { ...configured, CRESCEDIA_INVITE_TRANSPORT: undefined },
    { ...configured, CRESCEDIA_INVITE_TRANSPORT: 'unknown' },
    ...[undefined, 'false', 'TRUE', '1'].map(flag => ({ ...configured, CRESCEDIA_BREVO_DELIVERY_ENABLED: flag })),
    ...['BREVO_API_KEY', 'BREVO_SENDER_EMAIL'].flatMap(key => [undefined, ''].map(value => ({ ...configured, [key]: value }))),
  ];
  let calls = 0;
  const request = async () => { calls++; assert.fail('Disabled configuration attempted delivery'); };
  for (const values of variants) assert.equal(await deliverInvite(mail, env(values), request), false);
  assert.equal(calls, 0);
  assertPrivateLogs(logs);
});

test('Brevo sends one exact transactional request; 2xx means accepted by provider, not inbox delivery', async t => {
  forbidNetwork(t);
  const logs = captureConsole(t);
  for (const status of [201, 202]) {
    let calls = 0;
    const request = async (url, options) => {
      calls++;
      assertBrevoRequest(url, options);
      // The response body is not needed to recover or log a code.
      return new Response(JSON.stringify({ messageId: 'synthetic-response-detail' }), { status });
    };
    assert.equal(await deliverInvite(mail, env(configured), request), true);
    assert.equal(calls, 1, 'Accepted delivery must never be repeated');
  }
  assertPrivateLogs(logs);
});

test('Brevo rejects provider 4xx/429/5xx without fallback, retry or response detail logging', async t => {
  forbidNetwork(t);
  const logs = captureConsole(t);
  for (const status of [400, 401, 429, 500, 503]) {
    let calls = 0;
    const request = async (url, options) => {
      calls++;
      assertBrevoRequest(url, options);
      return new Response('synthetic-response-detail', { status });
    };
    assert.equal(await deliverInvite(mail, env(configured), request), false);
    assert.equal(calls, 1, 'Provider failure must not trigger a second request');
  }
  assertPrivateLogs(logs);
});

test('Brevo transport rejection propagates uncertainty without retry', async t => {
  forbidNetwork(t);
  const logs = captureConsole(t);
  for (const error of [
    new DOMException('synthetic-response-detail', 'TimeoutError'),
    new TypeError('synthetic-response-detail'),
  ]) {
    let calls = 0;
    const request = async (url, options) => {
      calls++;
      assertBrevoRequest(url, options);
      throw error;
    };
    // The adapter propagates transport uncertainty to the Edge handler; it
    // cannot safely infer whether the provider accepted that request.
    await assert.rejects(deliverInvite(mail, env(configured), request), observed => observed === error);
    assert.equal(calls, 1);
  }
  assertPrivateLogs(logs);
});

// Exercise the actual Edge handler in a closed in-process routing harness.
// No real Deno runtime, database, credentials, network or provider is used.
test('Edge records provider acceptance or failure once, with no invitation code/attempt/credential returned or logged', async t => {
  const logs = captureConsole(t);
  const apiRoot = 'https://backend.example.test';
  const actorId = '00000000-0000-4000-8000-000000000001';
  const familyId = '00000000-0000-4000-8000-000000000002';
  const invitationId = '00000000-0000-4000-8000-000000000003';
  const attemptId = '00000000-0000-4000-8000-000000000004';
  const actorBearer = 'Bearer synthetic-actor-session';
  const serviceCredential = ['fixture', 'service', 'credential'].join('-');
  const publicCredential = 'fixture-public-credential';
  const envValues = { ...configured, SUPABASE_URL: apiRoot, SUPABASE_ANON_KEY: publicCredential, SUPABASE_SERVICE_ROLE_KEY: serviceCredential };
  const json = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
  let handler;
  const previousDeno = Object.getOwnPropertyDescriptor(globalThis, 'Deno');
  Object.defineProperty(globalThis, 'Deno', { configurable: true, value: {
    env: { get: env(envValues) },
    serve: fn => { handler = fn; },
  } });
  t.after(() => {
    if (previousDeno) Object.defineProperty(globalThis, 'Deno', previousDeno);
    else delete globalThis.Deno;
  });
  // Prevent a real fetch even if the implementation ignores the injected adapter.
  let status;
  let calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(url);
    if (url === apiRoot + '/auth/v1/user') {
      assert.deepEqual(options.headers, { apikey: publicCredential, authorization: actorBearer });
      return json({ id: actorId, is_anonymous: false, email_confirmed_at: '2026-12-27T12:00:00Z' });
    }
    if (url === apiRoot + '/rest/v1/rpc/issue_guardian_invitation') {
      assert.equal(options.method, 'POST');
      assert.deepEqual(options.headers, { apikey: serviceCredential, authorization: 'Bearer ' + serviceCredential, 'content-type': 'application/json' });
      assert.deepEqual(JSON.parse(options.body), {
        p_actor_auth_id: actorId, p_family_id: familyId, p_email: recipient, p_invitation_id: null,
      });
      if (status === 'rate_limited' || status === 'forbidden') return json({ ok: false, error: status });
      return json({ ok: true, data: { invitation: { id: invitationId, email: recipient }, token: inviteCode, attemptId } });
    }
    if (url === 'https://api.brevo.com/v3/smtp/email') {
      assertBrevoRequest(url, options);
      if (status === 'timeout') throw new DOMException('synthetic-response-detail', 'TimeoutError');
      return new Response('synthetic-response-detail', { status });
    }
    if (url === apiRoot + '/rest/v1/rpc/record_guardian_invitation_delivery') {
      assert.equal(options.method, 'POST');
      assert.deepEqual(options.headers, { apikey: serviceCredential, authorization: 'Bearer ' + serviceCredential, 'content-type': 'application/json' });
      const sent = status === 201;
      assert.deepEqual(JSON.parse(options.body), { p_invitation_id: invitationId, p_attempt_id: attemptId, p_sent: sent });
      return json({ ok: true, data: { id: invitationId, delivery: sent ? 'sent' : 'failed' } });
    }
    assert.fail('Unexpected network route');
  });
  await import('../supabase/functions/guardian-invite/index.ts');
  assert.equal(typeof handler, 'function');
  for (status of [201, 429, 503, 'timeout']) {
    calls = [];
    const response = await handler(new Request(apiRoot + '/functions/v1/guardian-invite', {
      method: 'POST',
      headers: { authorization: actorBearer, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'issue', familyId, email: recipient }),
    }));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const body = await response.json();
    assert.deepEqual(body, { ok: true, data: { id: invitationId, delivery: status === 201 ? 'sent' : 'failed' } });
    assert.deepEqual(calls, [
      apiRoot + '/auth/v1/user', apiRoot + '/rest/v1/rpc/issue_guardian_invitation',
      'https://api.brevo.com/v3/smtp/email', apiRoot + '/rest/v1/rpc/record_guardian_invitation_delivery',
    ]);
    assert.equal(JSON.stringify(body).includes(inviteCode), false);
    assert.equal(JSON.stringify(body).includes(attemptId), false);
    assert.equal(JSON.stringify(body).includes(fixtureCredential), false);
    assert.equal(JSON.stringify(body).includes(serviceCredential), false);
  }
  for (status of ['rate_limited', 'forbidden']) {
    calls = [];
    const response = await handler(new Request(apiRoot + '/functions/v1/guardian-invite', {
      method: 'POST', headers: { authorization: actorBearer, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'issue', familyId, email: recipient }),
    }));
    assert.deepEqual(await response.json(), { ok: false, error: status });
    assert.deepEqual(calls, [apiRoot + '/auth/v1/user', apiRoot + '/rest/v1/rpc/issue_guardian_invitation'],
      'A denied reservation must never reach the provider or delivery recorder');
  }
  assertPrivateLogs(logs);
  assert.equal(logs.join('\n').includes(serviceCredential), false);
});


test('B05 link is token-free by default; only exact enabled configuration permits a fragment', async t=>{
  forbidNetwork(t);const logs=captureConsole(t);
  for(const flag of [undefined,'false','TRUE','true']) {
    let calls=0;
    const request=async(url,options)=>{calls++;assertBrevoRequest(url,options,flag==='true');return new Response(null,{status:201});};
    assert.equal(await deliverInvite(mail,env({...configured,CRESCEDIA_INVITE_FRAGMENT_EMAIL_ENABLED:flag}),request),true);
    assert.equal(calls,1);
  }
  assertPrivateLogs(logs);
});

test('B05 takes only exact invite fragment, never query or auth tokens, and removes it before use',()=>{
  const cases=[['#invite='+inviteCode,'','/convite',inviteCode,true],['#invite='+inviteCode.toUpperCase(),'','/convite',inviteCode,true],['#invite='+inviteCode+'&invite='+inviteCode,'','/convite','',true],['#invite='+inviteCode,'?invite=x','/convite','',true],['#access_token=fixture','','/convite','',true],['#invite=short','','/convite','',true],['#invite='+('z'.repeat(64)),'','/convite','',true],['#invite=%61'+inviteCode.slice(1),'','/convite','',true],['','','/convite','',false],['#invite='+inviteCode,'','/adulto/familia','',false],['','?invite='+inviteCode,'/convite','',true]];
  for(const [hash,search,pathname,wanted,scrubbed] of cases){
    const calls=[],state={fixture:true},location={hash,search,pathname};
    const history={state,replaceState:(...args)=>{calls.push(args);location.hash='';location.search='';}};
    assert.deepEqual(takeInviteCode(location,history),{ok:true,code:wanted});
    assert.deepEqual(calls,scrubbed?[[state,'',pathname]]:[]);
    if(scrubbed){assert.equal(location.hash,'');assert.equal(location.search,'');}
  }
});

test('B05 a blocked or ineffective URL scrub never releases an invitation; explicit retry sees the current URL',t=>{
  const logs=captureConsole(t);
  for(const variant of [{hash:'#invite='+inviteCode,search:''},{hash:'',search:'?invite='+inviteCode}]){
    const location={...variant,pathname:'/convite'};
    const state={fixture:true};
    assert.deepEqual(takeInviteCode(location,{state,replaceState:()=>{throw Error('synthetic-response-detail');}}),{ok:false});
    assert.deepEqual(takeInviteCode(location,{state,replaceState:()=>{}}),{ok:false});
    assert.deepEqual(location,{...variant,pathname:'/convite'});
    const retry=takeInviteCode(location,{state,replaceState:()=>{location.hash='';location.search='';}});
    assert.deepEqual(retry,{ok:true,code:variant.hash?inviteCode:''});
  }
  // A replace that throws after clearing the URL must not release the captured code.
  const location={hash:'#invite='+inviteCode,search:'',pathname:'/convite'};
  assert.deepEqual(takeInviteCode(location,{state:null,replaceState:()=>{location.hash='';throw Error('synthetic-response-detail');}}),{ok:false});
  assert.deepEqual(takeInviteCode(location,{state:null,replaceState:()=>assert.fail('Clean retry must not replace history')}),{ok:true,code:''});
  assertPrivateLogs(logs);
});
