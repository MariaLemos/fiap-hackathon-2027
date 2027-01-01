/** Capture only a family invitation on the exact route. Never use query tokens. */
export function takeInviteCode(location: Pick<Location,'pathname'|'hash'|'search'>, history: Pick<History,'replaceState'|'state'>): string {
  if(location.pathname!=='/convite'||(!location.hash&&!location.search)) return '';
  const match=location.search===''?/^#invite=([0-9a-fA-F]{64})$/.exec(location.hash):null;
  try { history.replaceState(history.state,'',location.pathname); } catch { return ''; }
  return match?.[1].toLowerCase()??'';
}
