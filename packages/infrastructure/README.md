# Infrastructure

Adaptadores externos, configuração pública e SDK Supabase único. `probeSupabase` valida a configuração, acessa somente o RPC de readiness e devolve resultado controlado sem vazar URL/chave/erro. Nenhuma autenticação persistente ou domínio implementado; a autorização real continua a cargo do backend/RLS. Consulte docs/implementation-b02-client.md.
