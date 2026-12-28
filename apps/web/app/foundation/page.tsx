'use client';
import { FoundationScreen } from '@hackathon/presentation';
import { probeSupabase } from '@hackathon/infrastructure';

function checkBackend() {
  return probeSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

export default function Page() {
  return <main><FoundationScreen probeBackend={checkBackend} /></main>;
}
