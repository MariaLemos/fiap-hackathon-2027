# Hackathon FIAP 2027

Projeto acadêmico da Pós Tech Front-end Engineering — Fase 5. Nome técnico do repositório; a tela de fundação não estabelece a identidade visual final.

## Estado da fundação

B01 em execução. Shells Next.js e Expo Router consomem o mesmo componente Tamagui e a mesma tela React. Instalação congelada, compatibilidade Expo, typecheck, builds e smoke HTTP da Web são verificados pelo GitHub Actions. A execução Android em emulador/aparelho, testes, regras de dependência e CI integral permanecem pendentes. Não há deploy ou release.

## Estrutura

- `apps/web`: entradas da aplicação Next.js (App Router).
- `apps/mobile`: entradas React Native/Expo Router.
- `packages/core`: domínio e aplicação independentes.
- `packages/infrastructure`: adaptadores externos (Supabase).
- `packages/ui`: design system universal Tamagui.
- `packages/presentation`: apresentação compartilhada e contrato de navegação.
- `supabase`: migrations, funções e testes do banco local.
- `docs/architecture`: decisões técnicas, propostas, rastreabilidade e verificador.

## Documentação

[Índice de decisões e rastreabilidade](docs/architecture/Indice-Decisoes-e-Rastreabilidade-Hackathon.md) · [Plano de execução](docs/architecture/Plano-Execucao-Hackathon-2027.md).

```sh
python3 docs/architecture/verificar_documentacao_hackathon.py --root docs/architecture --self-test
```

O verificador é obrigatório e não pode ser substituído por regeneração automática de hashes. Para instalar a estrutura atual, use Node 22.24.0 e pnpm 10.34.10: `pnpm install --frozen-lockfile`. O lockfile é único e versionado. Não usar dados reais ou credenciais; nenhum serviço pago está autorizado.

## Desenvolvimento

```sh
pnpm install --frozen-lockfile
pnpm dev:web       # Next.js
pnpm dev:mobile    # Expo (Android/iOS)
pnpm typecheck
pnpm build        # Next.js e export Android JS; não gera APK
pnpm --filter @hackathon/mobile check:expo
```

A tela técnica usa `packages/presentation` e `packages/ui`; estilos runtime, sem plugin/compiler Tamagui. Expo Android pode ser iniciado com `pnpm --filter @hackathon/mobile android` quando o emulador estiver disponível. Não há conta EAS nem distribuição pública necessária.
