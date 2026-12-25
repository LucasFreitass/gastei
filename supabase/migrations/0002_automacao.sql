-- A automação do iPhone entrega o texto de cada compra, com o app fechado. Ela
-- não entra na conta: usa uma chave própria, que só consegue adicionar.

create table public.chaves (
  dono uuid primary key references auth.users (id) on delete cascade,
  -- Só o resumo fica guardado. Quem ler o banco não consegue usar a chave.
  resumo bytea not null unique,
  criada_em timestamptz not null default now(),
  usada_em timestamptz,
  ultimo_texto text
);

-- O texto espera aqui até o app abrir, virar um gasto e ser apagado.
create table public.recebidos (
  dono uuid not null references auth.users (id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  texto text not null check (length(texto) between 1 and 500),
  recebido_em timestamptz not null default now(),
  primary key (dono, id)
);

alter table public.chaves enable row level security;
alter table public.recebidos enable row level security;

revoke all on public.chaves, public.recebidos from anon, authenticated;
grant select (dono, criada_em, usada_em) on public.chaves to authenticated;
grant select, delete on public.recebidos to authenticated;

create policy "cada pessoa vê só a situação da sua chave" on public.chaves
  for select to authenticated using ((select auth.uid()) = dono);
create policy "cada pessoa acessa só o que recebeu" on public.recebidos
  for all to authenticated
  using ((select auth.uid()) = dono) with check ((select auth.uid()) = dono);

-- Cria a chave ou troca a que existia, que para de valer. O texto dela só
-- aparece nesta resposta.
create function public.criar_chave() returns text
language plpgsql security definer set search_path = '' as $$
declare
  nova constant text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into public.chaves (dono, resumo)
  values ((select auth.uid()), sha256(convert_to(nova, 'UTF8')))
  on conflict (dono) do update set
    resumo = excluded.resumo, criada_em = now(), usada_em = null, ultimo_texto = null;
  return nova;
end;
$$;

-- Chamada pelo atalho do iPhone, sem login. Quem tem a chave só consegue
-- acrescentar textos: não lê, não altera e não descobre de quem ela é.
create function public.anotar(p_chave text, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  -- Um texto vazio também vai para a conferência, para nenhuma compra sumir.
  novo_texto constant text :=
    left(coalesce(nullif(btrim(p_texto, E' \t\r\n'), ''), 'Aviso sem texto'), 500);
  quem uuid;
  repetido boolean;
begin
  -- A trava na linha faz dois envios ao mesmo tempo esperarem um pelo outro.
  select c.dono, c.ultimo_texto = novo_texto and c.usada_em > now() - interval '1 minute'
  into quem, repetido
  from public.chaves c where c.resumo = sha256(convert_to(p_chave, 'UTF8'))
  for update;

  if quem is null then
    raise exception 'Chave inválida' using errcode = '28000';
  end if;
  if repetido then
    return;
  end if;
  -- Se a chave vazar, ninguém enche o banco com ela.
  if (select count(*) from public.recebidos r where r.dono = quem) >= 200 then
    raise exception 'Há textos demais esperando. Abra o app.' using errcode = '54000';
  end if;

  insert into public.recebidos (dono, texto) values (quem, novo_texto);
  update public.chaves c set usada_em = now(), ultimo_texto = novo_texto where c.dono = quem;
end;
$$;

revoke all on function public.criar_chave() from public, anon;
grant execute on function public.criar_chave() to authenticated;
revoke all on function public.anotar(text, text) from public, authenticated;
grant execute on function public.anotar(text, text) to anon;

-- Igual à anterior, mais os textos recebidos e a situação da chave.
create or replace function public.sincronizar(p_mudancas jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  eu constant uuid := (select auth.uid());
  mudanca jsonb;
  d jsonb;
begin
  for mudanca in
    select m.value from jsonb_array_elements(p_mudancas) with ordinality m order by m.ordinality
  loop
    d := mudanca -> 'dados';
    case (mudanca ->> 'acao') || ' ' || (mudanca ->> 'tabela')

      when 'gravar contas' then
        insert into public.contas as c (id, nome, tipo, valor, dia, desde, ate, parcelas)
        values (
          (d ->> 'id')::uuid, d ->> 'nome', d ->> 'tipo', (d ->> 'valor')::integer,
          (d ->> 'dia')::smallint, d ->> 'desde', d ->> 'ate', (d ->> 'parcelas')::smallint
        )
        on conflict (dono, id) do update set
          nome = excluded.nome, tipo = excluded.tipo, valor = excluded.valor, dia = excluded.dia,
          desde = excluded.desde, ate = excluded.ate, parcelas = excluded.parcelas;

      when 'apagar contas' then
        delete from public.contas c where c.dono = eu and c.id = (d ->> 'id')::uuid;

      when 'gravar registros' then
        -- Se outro aparelho apagou a conta, não há mais onde registrar.
        insert into public.registros as r (conta, mes, valor, paga_em)
        select c.id, d ->> 'mes', (d ->> 'valor')::integer, (d ->> 'pagaEm')::date
        from public.contas c where c.dono = eu and c.id = (d ->> 'conta')::uuid
        on conflict (dono, conta, mes) do update set
          valor = excluded.valor, paga_em = excluded.paga_em;

      when 'apagar registros' then
        delete from public.registros r
        where r.dono = eu and r.conta = (d ->> 'conta')::uuid and r.mes = d ->> 'mes';

      when 'gravar gastos' then
        insert into public.gastos as g
          (id, data, loja, valor, categoria, origem, meio, parcela_numero, parcela_total)
        values (
          (d ->> 'id')::uuid, (d ->> 'data')::date, d ->> 'loja', (d ->> 'valor')::integer,
          d ->> 'categoria', d ->> 'origem', d ->> 'meio',
          (d #>> '{parcela,numero}')::smallint, (d #>> '{parcela,total}')::smallint
        )
        on conflict (dono, id) do update set
          data = excluded.data, loja = excluded.loja, valor = excluded.valor,
          categoria = excluded.categoria, origem = excluded.origem, meio = excluded.meio,
          parcela_numero = excluded.parcela_numero, parcela_total = excluded.parcela_total;

      when 'apagar gastos' then
        delete from public.gastos g where g.dono = eu and g.id = (d ->> 'id')::uuid;

      when 'apagar recebidos' then
        delete from public.recebidos r where r.dono = eu and r.id = (d ->> 'id')::uuid;

      when 'gravar ajustes' then
        insert into public.ajustes as a (limite_dia_a_dia, nomes)
        values ((d ->> 'limiteDiaADia')::integer, d -> 'nomes')
        on conflict (dono) do update set
          limite_dia_a_dia = excluded.limite_dia_a_dia, nomes = excluded.nomes;

      else
        raise exception 'Mudança desconhecida: %', mudanca using errcode = '22023';
    end case;
  end loop;

  return jsonb_build_object(
    'contas', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'nome', c.nome, 'tipo', c.tipo, 'valor', c.valor, 'dia', c.dia,
        'desde', c.desde, 'ate', c.ate, 'parcelas', c.parcelas
      )), '[]') from public.contas c where c.dono = eu
    ),
    'registros', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'conta', r.conta, 'mes', r.mes, 'valor', r.valor, 'pagaEm', r.paga_em
      )), '[]') from public.registros r where r.dono = eu
    ),
    'gastos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', g.id, 'data', g.data, 'loja', g.loja, 'valor', g.valor, 'categoria', g.categoria,
        'origem', g.origem, 'meio', g.meio,
        'parcela', case when g.parcela_total is not null then
          jsonb_build_object('numero', g.parcela_numero, 'total', g.parcela_total) end
      )), '[]') from public.gastos g where g.dono = eu
    ),
    'ajustes', (
      select jsonb_build_object('limiteDiaADia', a.limite_dia_a_dia, 'nomes', a.nomes)
      from public.ajustes a where a.dono = eu
    ),
    'recebidos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', r.id, 'texto', r.texto, 'recebidoEm', r.recebido_em
      )), '[]') from public.recebidos r where r.dono = eu
    ),
    'chave', (
      select jsonb_build_object('criadaEm', c.criada_em, 'usadaEm', c.usada_em)
      from public.chaves c where c.dono = eu
    )
  );
end;
$$;
