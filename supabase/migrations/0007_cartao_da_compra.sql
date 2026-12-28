-- Uma compra pode ter o cartão antes de ter a fatura: a conta já é conhecida, e o
-- mês só vem com o arquivo importado.
alter table public.gastos
  drop constraint gastos_check1,
  add constraint gastos_fatura_check check (fatura_mes is null or fatura_conta is not null);

alter table public.registros
  -- A fatura fechada foi importada: o que não veio nela é da próxima.
  add column fechada boolean not null default false,
  -- Em uma fatura, as compras sem arquivo são somadas a este valor. Se a pessoa
  -- digitar menos que a soma delas, a diferença fica negativa.
  drop constraint registros_valor_check;

-- Igual à anterior, mais a fatura fechada.
create or replace function public.estado_de(p_dono uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'contas', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'nome', c.nome, 'tipo', c.tipo, 'valor', c.valor, 'dia', c.dia,
        'desde', c.desde, 'ate', c.ate, 'parcelas', c.parcelas, 'cor', c.cor
      )), '[]') from public.contas c where c.dono = p_dono
    ),
    'registros', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'conta', r.conta, 'mes', r.mes, 'valor', r.valor, 'pagaEm', r.paga_em,
        'fechada', r.fechada
      )), '[]') from public.registros r where r.dono = p_dono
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
      )), '[]') from public.gastos g where g.dono = p_dono
    ),
    'ajustes', (
      select jsonb_build_object(
        'limiteDiaADia', a.limite_dia_a_dia, 'nomes', a.nomes,
        'avisos', jsonb_build_object('vencimento', a.avisar_vencimento, 'limite', a.avisar_limite),
        'separar', case when a.separar_nome is not null then
          jsonb_build_object('nome', a.separar_nome, 'porcento', a.separar_porcento) end
      )
      from public.ajustes a where a.dono = p_dono
    ),
    'recebidos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', r.id, 'texto', r.texto, 'recebidoEm', r.recebido_em
      )), '[]') from public.recebidos r where r.dono = p_dono
    ),
    'chave', (
      select jsonb_build_object('criadaEm', c.criada_em, 'usadaEm', c.usada_em)
      from public.chaves c where c.dono = p_dono
    ),
    'historico', (
      select coalesce(jsonb_agg(jsonb_build_object('mes', h.mes, 'total', h.total)), '[]')
      from public.historico h where h.dono = p_dono
    )
  );
$$;

-- Igual à anterior, mais a fatura fechada.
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
        insert into public.contas as c (id, nome, tipo, valor, dia, desde, ate, parcelas, cor)
        values (
          (d ->> 'id')::uuid, d ->> 'nome', d ->> 'tipo', (d ->> 'valor')::integer,
          (d ->> 'dia')::smallint, d ->> 'desde', d ->> 'ate', (d ->> 'parcelas')::smallint,
          d ->> 'cor'
        )
        on conflict (dono, id) do update set
          nome = excluded.nome, tipo = excluded.tipo, valor = excluded.valor, dia = excluded.dia,
          desde = excluded.desde, ate = excluded.ate, parcelas = excluded.parcelas,
          -- Uma versão antiga do app não manda a cor: vale a que já estava.
          cor = case when d ? 'cor' then excluded.cor else c.cor end;

      when 'apagar contas' then
        delete from public.contas c where c.dono = eu and c.id = (d ->> 'id')::uuid;

      when 'gravar registros' then
        -- Se outro aparelho apagou a conta, não há mais onde registrar.
        insert into public.registros as r (conta, mes, valor, paga_em, fechada)
        select c.id, d ->> 'mes', (d ->> 'valor')::integer, (d ->> 'pagaEm')::date,
          coalesce((d ->> 'fechada')::boolean, false)
        from public.contas c where c.dono = eu and c.id = (d ->> 'conta')::uuid
        on conflict (dono, conta, mes) do update set
          valor = excluded.valor, paga_em = excluded.paga_em,
          -- Uma versão antiga do app não manda se fechou: vale o que já estava.
          fechada = coalesce((d ->> 'fechada')::boolean, r.fechada);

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
        -- O que uma versão antiga do app não manda fica como estava.
        insert into public.ajustes as a (
          limite_dia_a_dia, nomes, avisar_vencimento, avisar_limite, separar_nome, separar_porcento
        )
        values (
          (d ->> 'limiteDiaADia')::integer, d -> 'nomes',
          coalesce((d #>> '{avisos,vencimento}')::boolean, true),
          coalesce((d #>> '{avisos,limite}')::boolean, true),
          d #>> '{separar,nome}', (d #>> '{separar,porcento}')::smallint
        )
        on conflict (dono) do update set
          limite_dia_a_dia = excluded.limite_dia_a_dia, nomes = excluded.nomes,
          avisar_vencimento =
            coalesce((d #>> '{avisos,vencimento}')::boolean, a.avisar_vencimento),
          avisar_limite = coalesce((d #>> '{avisos,limite}')::boolean, a.avisar_limite),
          separar_nome = case when d ? 'separar' then excluded.separar_nome else a.separar_nome end,
          separar_porcento =
            case when d ? 'separar' then excluded.separar_porcento else a.separar_porcento end;

      else
        raise exception 'Mudança desconhecida: %', mudanca using errcode = '22023';
    end case;
  end loop;

  return public.estado_de(eu);
end;
$$;
