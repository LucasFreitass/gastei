-- Avisos de vencimento e de limite, entregues com o app fechado. Quem decide e
-- envia é a função "avisos" (supabase/functions). O banco guarda para onde
-- enviar, chama a função na hora certa e não deixa um aviso sair duas vezes.

create extension if not exists pg_net;
create extension if not exists pg_cron;

alter table public.ajustes
  add column avisar_vencimento boolean not null default true,
  add column avisar_limite boolean not null default true;

-- Cada aparelho que ligou os avisos. O endereço é criado pelo navegador.
create table public.aparelhos (
  -- Só serviços de entrega conhecidos, para a função nunca chamar outro lugar.
  endereco text primary key check (
    length(endereco) <= 1000 and endereco ~ (
      '^https://([a-z0-9-]+\.push\.apple\.com|fcm\.googleapis\.com'
      || '|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)/'
    )
  ),
  dono uuid not null references auth.users (id) on delete cascade,
  -- As chaves com que a mensagem é cifrada. Só o aparelho consegue ler.
  p256dh text not null check (length(p256dh) between 80 and 100),
  auth text not null check (length(auth) between 16 and 40)
);
create index on public.aparelhos (dono);

-- O que já foi avisado: 'vencimento 2027-01-10', 'limite 2027-01 ...'.
create table public.avisos_enviados (
  dono uuid not null references auth.users (id) on delete cascade,
  chave text not null check (length(chave) between 1 and 100),
  enviado_em timestamptz not null default now(),
  primary key (dono, chave)
);

-- Uma linha só, criada pela própria função na primeira vez que alguém liga os
-- avisos. Ninguém precisa copiar chave nenhuma.
create table public.servico_de_avisos (
  unica boolean primary key default true check (unica),
  endereco text not null,
  publica text not null,
  privada jsonb not null,
  -- Prova para a função que o pedido veio deste banco.
  gatilho text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);

-- Sem nenhuma política: só as funções abaixo leem e escrevem nestas tabelas.
alter table public.aparelhos enable row level security;
alter table public.avisos_enviados enable row level security;
alter table public.servico_de_avisos enable row level security;
revoke all on public.aparelhos, public.avisos_enviados, public.servico_de_avisos
  from anon, authenticated;

-- Tudo o que uma pessoa tem. Usa as permissões de quem chama.
create function public.estado_de(p_dono uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'contas', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'nome', c.nome, 'tipo', c.tipo, 'valor', c.valor, 'dia', c.dia,
        'desde', c.desde, 'ate', c.ate, 'parcelas', c.parcelas
      )), '[]') from public.contas c where c.dono = p_dono
    ),
    'registros', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'conta', r.conta, 'mes', r.mes, 'valor', r.valor, 'pagaEm', r.paga_em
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
        'avisos', jsonb_build_object('vencimento', a.avisar_vencimento, 'limite', a.avisar_limite)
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

-- Igual à anterior, mais os avisos nos ajustes. A leitura foi para estado_de.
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
        -- Uma versão antiga do app não manda os avisos: vale o que já estava.
        insert into public.ajustes as a (limite_dia_a_dia, nomes, avisar_vencimento, avisar_limite)
        values (
          (d ->> 'limiteDiaADia')::integer, d -> 'nomes',
          coalesce((d #>> '{avisos,vencimento}')::boolean, true),
          coalesce((d #>> '{avisos,limite}')::boolean, true)
        )
        on conflict (dono) do update set
          limite_dia_a_dia = excluded.limite_dia_a_dia, nomes = excluded.nomes,
          avisar_vencimento =
            coalesce((d #>> '{avisos,vencimento}')::boolean, a.avisar_vencimento),
          avisar_limite = coalesce((d #>> '{avisos,limite}')::boolean, a.avisar_limite);

      else
        raise exception 'Mudança desconhecida: %', mudanca using errcode = '22023';
    end case;
  end loop;

  return public.estado_de(eu);
end;
$$;

-- O mesmo aparelho pode mudar de dono, quando outra pessoa entra nele.
create function public.guardar_aparelho(p_endereco text, p_p256dh text, p_auth text) returns void
language sql security definer set search_path = '' as $$
  insert into public.aparelhos (endereco, dono, p256dh, auth)
  values (p_endereco, (select auth.uid()), p_p256dh, p_auth)
  on conflict (endereco) do update set
    dono = excluded.dono, p256dh = excluded.p256dh, auth = excluded.auth;
$$;

-- Cada pessoa esquece só os seus. A função "avisos" não tem dono e esquece
-- qualquer um, quando o serviço de entrega diz que ele não existe mais.
create function public.esquecer_aparelho(p_endereco text) returns void
language sql security definer set search_path = '' as $$
  delete from public.aparelhos a
  where a.endereco = p_endereco and a.dono = coalesce((select auth.uid()), a.dono);
$$;

-- Daqui para baixo, só a função "avisos" chama.

-- As chaves do serviço. Se ainda não existem, guarda as que vieram.
create function public.servico_dos_avisos(p_novo jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_novo is not null then
    insert into public.servico_de_avisos (endereco, publica, privada)
    values (p_novo ->> 'endereco', p_novo ->> 'publica', p_novo -> 'privada')
    on conflict (unica) do nothing;
  end if;
  return (
    select jsonb_build_object('publica', s.publica, 'privada', s.privada, 'gatilho', s.gatilho)
    from public.servico_de_avisos s
  );
end;
$$;

-- Quem ligou os avisos, com os aparelhos e os dados para decidir o que enviar.
create function public.quem_avisar(p_dono uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'dono', q.dono, 'aparelhos', q.aparelhos, 'estado', public.estado_de(q.dono)
  )), '[]')
  from (
    select a.dono, jsonb_agg(jsonb_build_object(
      'endereco', a.endereco, 'p256dh', a.p256dh, 'auth', a.auth
    )) as aparelhos
    from public.aparelhos a where p_dono is null or a.dono = p_dono group by a.dono
  ) q;
$$;

-- Marca como enviados e devolve só os que ainda não tinham saído. Dois pedidos
-- ao mesmo tempo nunca recebem o mesmo aviso.
create function public.reservar_avisos(p_dono uuid, p_chaves text[]) returns jsonb
language sql security definer set search_path = '' as $$
  with novos as (
    insert into public.avisos_enviados (dono, chave)
    select p_dono, c from unnest(p_chaves) c
    on conflict do nothing returning chave
  )
  select coalesce(jsonb_agg(n.chave), '[]') from novos n;
$$;

-- Desfaz a marca quando nenhum aparelho recebeu, para tentar de novo depois.
create function public.liberar_avisos(p_dono uuid, p_chaves text[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.avisos_enviados e where e.dono = p_dono and e.chave = any (p_chaves);
$$;

-- Acorda a função. Sem dono é a rotina do dia; com dono, chegou uma compra.
create function public.chamar_avisos(p_dono uuid default null) returns void
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := s.endereco,
    body := jsonb_build_object('dono', p_dono),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-gatilho', s.gatilho),
    timeout_milliseconds := 30000
  )
  from public.servico_de_avisos s
  where exists (select 1 from public.aparelhos a where p_dono is null or a.dono = p_dono);
$$;

create function public.avisar_da_compra() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.chamar_avisos(new.dono);
  return null;
exception when others then
  -- O aviso é um extra: nenhum problema nele pode perder a compra.
  return null;
end;
$$;

create trigger avisar_da_compra after insert on public.recebidos
  for each row execute function public.avisar_da_compra();

revoke all on function
  public.estado_de(uuid), public.guardar_aparelho(text, text, text),
  public.esquecer_aparelho(text), public.servico_dos_avisos(jsonb), public.quem_avisar(uuid),
  public.reservar_avisos(uuid, text[]), public.liberar_avisos(uuid, text[]),
  public.chamar_avisos(uuid), public.avisar_da_compra()
  from public, anon, authenticated;
grant execute on function
  public.estado_de(uuid), public.guardar_aparelho(text, text, text), public.esquecer_aparelho(text)
  to authenticated;
grant execute on function
  public.esquecer_aparelho(text), public.servico_dos_avisos(jsonb), public.quem_avisar(uuid),
  public.reservar_avisos(uuid, text[]), public.liberar_avisos(uuid, text[])
  to service_role;

-- 9h em Brasília. A segunda vez cobre uma falha na primeira: o que já foi
-- entregue não sai de novo.
select cron.schedule('avisos-do-dia', '0,30 12 * * *', 'select public.chamar_avisos()');
