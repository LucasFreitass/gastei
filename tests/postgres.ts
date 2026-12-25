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
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    alter default privileges in schema public
      grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public
      grant execute on functions to anon, authenticated, service_role;

    -- No lugar das extensões pg_net e pg_cron: só guardam o que foi pedido.
    create schema net;
    create table net.pedidos (id serial, url text, body jsonb, headers jsonb);
    create function net.http_post(
      url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}',
      timeout_milliseconds integer default 2000
    ) returns bigint language sql as $$
      insert into net.pedidos (url, body, headers) values (url, body, headers) returning id
    $$;
    create schema cron;
    create table cron.tarefas (nome text, quando text, comando text);
    create function cron.schedule(text, text, text) returns bigint language sql as $$
      insert into cron.tarefas values ($1, $2, $3) returning 1
    $$;
  `)
  for (const arquivo of readdirSync(MIGRACOES).sort()) {
    const sql = readFileSync(`${MIGRACOES}/${arquivo}`, 'utf8')
    await pg.exec(sql.replace(/^create extension .*$/gm, ''))
  }
  return pg
}

export async function criarPessoa(pg: PGlite, id: string = crypto.randomUUID()): Promise<string> {
  await pg.query('insert into auth.users (id) values ($1)', [id])
  return id
}

/**
 * Executa como o Supabase faz: com o papel e a identidade de quem chamou. Nulo é
 * alguém sem conta.
 */
export async function como<T>(
  pg: PGlite,
  pessoa: string | null,
  sql: string,
  valores: unknown[] = [],
): Promise<T[]> {
  return executar(pg, pessoa ? 'authenticated' : 'anon', pessoa, sql, valores)
}

/** Com a chave secreta, que só a função "avisos" tem. */
export async function comoServico<T>(
  pg: PGlite,
  sql: string,
  valores: unknown[] = [],
): Promise<T[]> {
  return executar(pg, 'service_role', null, sql, valores)
}

function executar<T>(
  pg: PGlite,
  papel: string,
  pessoa: string | null,
  sql: string,
  valores: unknown[],
): Promise<T[]> {
  return pg.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [pessoa ?? ''])
    await tx.exec(`set local role ${papel}`)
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
