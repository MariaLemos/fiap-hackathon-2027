import { z } from 'zod';
export const emailSchema=z.object({email:z.string().trim().email('Informe um e-mail válido.').max(254)});
export const acceptSchema=z.object({token:z.string().trim().toLowerCase().regex(/^[0-9a-f]{64}$/,'Informe o código completo do convite.'),displayName:z.string().trim().min(1,'Informe seu nome.').max(100),email:z.string(),password:z.string()});
export type AcceptInput=z.infer<typeof acceptSchema>;
