# Infrastructure

Implementações de portas do core e adaptadores Supabase; não exportar credenciais aos clientes.

`src/supabase-config.ts` valida a configuração pública compartilhada. Entradas das plataformas devem passar explicitamente URL e chave publishable/anon via env público, tratar `ok: false` como configuração indisponível e nunca mostrar o valor em logs/erros. URL HTTP é permitida apenas para loopback/emulador local; demo usa HTTPS. A validação da chave pública rejeita formatos privilegiados, mas a autorização dos recursos é responsabilidade do backend e RLS; nunca tratá-la como autorização. A integração dos clientes será feita após a coordenação com B03.
