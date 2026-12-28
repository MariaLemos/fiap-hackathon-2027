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
    if (!/^b0[45]-[a-z0-9-]+@example\.com$/.test(mail.to)) return false;
    const result = await request('http://mailpit:8025/api/v1/send', {
      method: 'POST', headers: {'content-type':'application/json'},
      body: JSON.stringify({From:{Email:'crescedia@example.com',Name:'CresceDia Local'},To:[{Email:mail.to}],Subject:subject,Text:body}),
      signal: AbortSignal.timeout(10000),
    });
    return result.ok;
  }
  if (mode === 'brevo' && env('CRESCEDIA_BREVO_DELIVERY_ENABLED') === 'true') {
    const apiKey=env('BREVO_API_KEY'), sender=env('BREVO_SENDER_EMAIL');
    if (!apiKey || !sender) return false;
    const result = await request('https://api.brevo.com/v3/smtp/email',{
      method:'POST',headers:{'content-type':'application/json','api-key':apiKey},
      body:JSON.stringify({sender:{name:'CresceDia',email:sender},to:[{email:mail.to}],subject,textContent:body}),
      signal:AbortSignal.timeout(10000),
    });
    return result.ok;
  }
  return false;
}
