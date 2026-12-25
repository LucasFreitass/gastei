/** A função "avisos" no Supabase, que entrega sozinho o endereço e as chaves do projeto. */
import { criarServico } from './avisos.ts'

declare const Deno: {
  env: { get(nome: string): string | undefined }
  serve(atender: (pedido: Request) => Promise<Response>): void
}

const chavePadrao = (variavel: string): string =>
  JSON.parse(Deno.env.get(variavel) ?? '{}').default ?? ''

Deno.serve(
  criarServico({
    url: Deno.env.get('SUPABASE_URL') ?? '',
    chavePublica: chavePadrao('SUPABASE_PUBLISHABLE_KEYS'),
    chaveSecreta: chavePadrao('SUPABASE_SECRET_KEYS'),
  }),
)
