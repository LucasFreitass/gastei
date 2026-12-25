-- Liga cada compra à fatura em que veio, guarda os gastos divididos e os totais
-- dos meses anteriores ao app.

alter table public.gastos
  -- Sem chave estrangeira: apagar a conta não pode travar nem apagar a compra.
  add column fatura_conta uuid,
  -- Mês do vencimento, como nos registros.
  add column fatura_mes public.mes,
  -- O valor é sempre o da compra inteira. O resto alguém devolve.
  add column minha_parte integer,
  add column dividido_com text check (length(btrim(dividido_com)) between 1 and 60),
  add column devolvida boolean,
  add check ((fatura_conta is null) = (fatura_mes is null)),
  add check (minha_parte between 0 and valor),
  add check ((minha_parte is null) = (devolvida is null)),
  add check (minha_parte is not null or dividido_com is null);

-- Só o total de cada mês. Carregado uma vez, direto no banco: o app só lê.
create table public.historico (
  dono uuid not null references auth.users (id) on delete cascade,
  mes public.mes not null,
  total integer not null check (total >= 0),
  primary key (dono, mes)
);

alter table public.historico enable row level security;
revoke all on public.historico from anon, authenticated;
grant select on public.historico to authenticated;
create policy "cada pessoa vê só o seu histórico" on public.historico
  for select to authenticated using ((select auth.uid()) = dono);

-- Igual à anterior, mais a fatura e a divisão de cada gasto e o histórico.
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
          (id, data, loja, valor, categoria, origem, meio, parcela_numero, parcela_total,
           fatura_conta, fatura_mes, minha_parte, dividido_com, devolvida)
        values (
          (d ->> 'id')::uuid, (d ->> 'data')::date, d ->> 'loja', (d ->> 'valor')::integer,
          d ->> 'categoria', d ->> 'origem', d ->> 'meio',
          (d #>> '{parcela,numero}')::smallint, (d #>> '{parcela,total}')::smallint,
          (d #>> '{fatura,conta}')::uuid, d #>> '{fatura,mes}',
          (d #>> '{divisao,minhaParte}')::integer, d #>> '{divisao,com}',
          (d #>> '{divisao,devolvida}')::boolean
        )
        on conflict (dono, id) do update set
          data = excluded.data, loja = excluded.loja, valor = excluded.valor,
          categoria = excluded.categoria, origem = excluded.origem, meio = excluded.meio,
          parcela_numero = excluded.parcela_numero, parcela_total = excluded.parcela_total,
          fatura_conta = excluded.fatura_conta, fatura_mes = excluded.fatura_mes,
          minha_parte = excluded.minha_parte, dividido_com = excluded.dividido_com,
          devolvida = excluded.devolvida;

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
          jsonb_build_object('numero', g.parcela_numero, 'total', g.parcela_total) end,
        'fatura', case when g.fatura_conta is not null then
          jsonb_build_object('conta', g.fatura_conta, 'mes', g.fatura_mes) end,
        'divisao', case when g.minha_parte is not null then
          jsonb_build_object(
            'minhaParte', g.minha_parte, 'com', g.dividido_com, 'devolvida', g.devolvida
          ) end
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
    ),
    'historico', (
      select coalesce(jsonb_agg(jsonb_build_object('mes', h.mes, 'total', h.total)), '[]')
      from public.historico h where h.dono = eu
    )
  );
end;
$$;
