import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import type { Mudanca } from '../src/dados/banco.ts'
import type { Estado, Nuvem } from '../src/dados/sincronizar.ts'

const MIGRACOES = 'supabase/migrations'

/** Um Postgres de verdade, em memória, com o que o Supabase traz de fábrica. */
export async function criarPostgres(): Promise<PGlite> {
  const pg = await PGlite.create()
  await pg.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth, public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
  `)
  for (const arquivo of readdirSync(MIGRACOES).sort()) {
    await pg.exec(readFileSync(`${MIGRACOES}/${arquivo}`, 'utf8'))
  }
  return pg
}

export async function criarPessoa(pg: PGlite, id: string = crypto.randomUUID()): Promise<string> {
  await pg.query('insert into auth.users (id) values ($1)', [id])
  return id
}

/** Executa como o Supabase faz: com o papel e a identidade de quem chamou. */
export async function como<T>(
  pg: PGlite,
  pessoa: string | null,
  sql: string,
  valores: unknown[] = [],
): Promise<T[]> {
  return pg.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [pessoa ?? ''])
    await tx.exec(`set local role ${pessoa ? 'authenticated' : 'anon'}`)
    return (await tx.query<T>(sql, valores)).rows
  })
}

export function nuvemDe(pg: PGlite, pessoa: string): Nuvem {
  return {
    async sincronizar(mudancas: Mudanca[]) {
      const sql = 'select public.sincronizar($1) r'
      const [linha] = await como<{ r: Estado }>(pg, pessoa, sql, [JSON.stringify(mudancas)])
      if (!linha) throw new Error('O banco não respondeu')
      return linha.r
    },
  }
}
