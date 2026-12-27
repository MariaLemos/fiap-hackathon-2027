# Hackathon FIAP 2027 — diretrizes do repositório

- Fonte de decisões: `docs/architecture/Indice-Decisoes-e-Rastreabilidade-Hackathon.md` e ADRs aceitos. Não converter proposta em decisão sem aprovação explícita.
- Preservar o escopo acadêmico e os diferenciais aprovados. Trabalhar por fluxos verticais Web/Mobile.
- pnpm Workspaces + Turborepo; core independente, apresentação universal e adaptadores de plataforma separados conforme ADR-006.
- Revisar os impactos cruzados, atualizar índice/registro/ADRs em conjunto e executar `python3 docs/architecture/verificar_documentacao_hackathon.py --root docs/architecture --self-test`. Não recalcular hashes para mascarar falhas ou declarar conclusão sem evidência de execução.
- Alterações por branch e PR. Não publicar releases, adquirir serviços ou provisionar provedores pendentes sem autorização. Nunca versionar credenciais, dados pessoais de usuários ou seeds reais.
