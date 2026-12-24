-- Banco do Gastei. Valores sempre em centavos inteiros; meses como 'aaaa-mm'.

create domain public.mes as text check (value ~ '^\d{4}-(0[1-9]|1[0-2])$');

-- Conta que se repete todo mês. A fatura do cartão também é uma conta a pagar,
-- mas não soma no total do mês, porque as compras dela já contaram.
create table public.contas (
  dono uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  nome text not null check (length(btrim(nome)) between 1 and 60),
  tipo text not null check (tipo in ('fixa', 'fatura')),
  valor integer not null check (valor >= 0),
  dia smallint not null check (dia between 1 and 31),
  desde public.mes not null,
  ate public.mes check (ate >= desde),
  parcelas smallint check (parcelas between 2 and 600),
  primary key (dono, id),
  check (parcelas is null or ate is not null)
);

-- O que uma conta teve de próprio em um mês: o valor daquele mês e o pagamento.
create table public.registros (
  dono uuid not null default auth.uid(),
  conta uuid not null,
  mes public.mes not null,
  valor integer not null check (valor >= 0),
  paga_em date,
  primary key (dono, conta, mes),
  foreign key (dono, conta) references public.contas (dono, id) on delete cascade
);

create table public.gastos (
  dono uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  data date not null,
  loja text not null check (length(btrim(loja)) between 1 and 80),
  -- Negativo é estorno.
  valor integer not null check (valor <> 0),
  categoria text not null check (length(categoria) between 1 and 40),
  origem text not null check (origem in ('manual', 'automacao', 'importacao')),
  meio text not null check (meio in ('cartao', 'pix', 'dinheiro')),
  parcela_numero smallint,
  parcela_total smallint,
  primary key (dono, id),
  check (
    (parcela_numero is null and parcela_total is null)
    or (parcela_numero between 1 and parcela_total)
  )
);

create table public.ajustes (
  dono uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  limite_dia_a_dia integer check (limite_dia_a_dia > 0),
  -- Nome que a pessoa deu a cada categoria.
  nomes jsonb not null default '{}' check (jsonb_typeof(nomes) = 'object')
);

alter table public.contas enable row level security;
alter table public.registros enable row level security;
alter table public.gastos enable row level security;
alter table public.ajustes enable row level security;

revoke all on public.contas, public.registros, public.gastos, public.ajustes
  from anon, authenticated;
grant select, insert, update, delete
  on public.contas, public.registros, public.gastos, public.ajustes to authenticated;

create policy "cada pessoa acessa só as suas contas" on public.contas
  for all to authenticated
  using ((select auth.uid()) = dono) with check ((select auth.uid()) = dono);
create policy "cada pessoa acessa só os seus registros" on public.registros
  for all to authenticated
  using ((select auth.uid()) = dono) with check ((select auth.uid()) = dono);
create policy "cada pessoa acessa só os seus gastos" on public.gastos
  for all to authenticated
  using ((select auth.uid()) = dono) with check ((select auth.uid()) = dono);
create policy "cada pessoa acessa só os seus ajustes" on public.ajustes
  for all to authenticated
  using ((select auth.uid()) = dono) with check ((select auth.uid()) = dono);

-- Recebe o que mudou no aparelho e devolve como tudo ficou. Grava o lote
-- inteiro ou nada, e reenviar o mesmo lote não muda o resultado: se a resposta
-- se perder no caminho, o aparelho só repete o pedido.
-- Usa as permissões de quem chama, então as regras acima valem.
create function public.sincronizar(p_mudancas jsonb) returns jsonb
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
    )
  );
end;
$$;

revoke all on function public.sincronizar(jsonb) from public, anon;
grant execute on function public.sincronizar(jsonb) to authenticated;
