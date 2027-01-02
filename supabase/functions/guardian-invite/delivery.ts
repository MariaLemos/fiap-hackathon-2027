// B05 delivery adapter. Only server-side Edge may see the single-use token.
type Mail = { to: string; token: string };
type Env = (key: string) => string | undefined;
export async function deliverInvite(mail: Mail, env: Env, request: typeof fetch = fetch): Promise<boolean> {
  const mode = env('CRESCEDIA_INVITE_TRANSPORT');
  const subject = 'Convite para CresceDia';
  const body = 'Você recebeu um convite de responsável para CresceDia. Entre com seu e-mail confirmado e informe este código de convite: ' + mail.token +
    '\nO código é pessoal, temporário e de uso único. Não compartilhe.';
  if (mode === 'mailpit-local') {
    // Strict local-only test transport: no public email or arbitrary URL.
    if (!/^b0[45]-[a-z0-9-]+@example\.com$/.test(mail.to)) { console.warn('B05_MAILPIT recipient_rejected'); return false; }
    // Legacy CLI uses a project-scoped container name on its Docker network.
    // Never accept a URL from a client or forward to an external host.
    // Probe only two known legacy service names, using a read-only health
    // request. Never retry POST after a possibly successful delivery.
    let localEndpoint:string|undefined;
    for(const alias of ['mailpit','inbucket']){
      const endpoint='http://supabase_'+alias+'_crescedia-local:8025/api/v1';
      try {
        const probe=await request(endpoint+'/messages?limit=1',{signal:AbortSignal.timeout(3000)});
        await probe.body?.cancel().catch(()=>{});
        console.info('B05_MAILPIT probe_'+alias+'='+probe.status);
        if(probe.ok){localEndpoint=endpoint+'/send';break;}
      } catch { console.warn('B05_MAILPIT probe_'+alias+'_error'); }
    }
    if(!localEndpoint) return false;
    try {
      const result = await request(localEndpoint, {
      method: 'POST', headers: {'content-type':'application/json'},
      body: JSON.stringify({From:{Email:'crescedia@example.com',Name:'CresceDia Local'},To:[{Email:mail.to}],Subject:subject,Text:body}),
      signal: AbortSignal.timeout(10000),
    });
      console.info('B05_MAILPIT http_status='+result.status);
      return result.ok;
    } catch { console.warn('B05_MAILPIT transport_error'); return false; }
  }
  if (mode === 'brevo' && env('CRESCEDIA_BREVO_DELIVERY_ENABLED') === 'true') {
    const apiKey=env('BREVO_API_KEY'), sender=env('BREVO_SENDER_EMAIL');
    if (!apiKey || !sender) return false;
    // Default to a token-free URL until end-to-end no-rewrite/no-tracking delivery is verified.
    const acceptUrl='https://crescedia-demo.vercel.app/convite'+(env('CRESCEDIA_INVITE_FRAGMENT_EMAIL_ENABLED')==='true'?'#invite='+mail.token:'');
    const brevoBody=body+'\nAbra seu convite: '+acceptUrl+'\nSe o código não for preenchido, copie o código completo acima.';
    const result = await request('https://api.brevo.com/v3/smtp/email',{
      method:'POST',headers:{'content-type':'application/json','api-key':apiKey},
      body:JSON.stringify({sender:{name:'CresceDia',email:sender},to:[{email:mail.to}],subject,textContent:brevoBody}),
      signal:AbortSignal.timeout(10000),
    });
    return result.ok;
  }
  console.warn('B05_MAILPIT transport_not_configured');
  return false;
}
