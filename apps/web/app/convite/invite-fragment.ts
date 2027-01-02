export type InviteCaptureResult={ok:true;code:string}|{ok:false};

/** Capture only a family invitation on the exact route. Never use query tokens. */
export function takeInviteCode(location: Pick<Location,'pathname'|'hash'|'search'>, history: Pick<History,'replaceState'|'state'>): InviteCaptureResult {
  if(location.pathname!=='/convite'||(!location.hash&&!location.search)) return {ok:true,code:''};
  const match=location.search===''?/^#invite=([0-9a-fA-F]{64})$/.exec(location.hash):null;
  try { history.replaceState(history.state,'',location.pathname); } catch { return {ok:false}; }
  // The browser must have actually removed the sensitive URL, not merely
  // returned from replaceState. Never release a code on a failed scrub.
  if(location.pathname!=='/convite'||location.hash||location.search)return {ok:false};
  return {ok:true,code:match?.[1].toLowerCase()??''};
}
