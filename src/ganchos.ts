import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { banco } from './dados/atual.ts'
import { UNICA } from './dados/banco.ts'
import { enviarAgora, lerEnvio, ouvirEnvio } from './dados/envio.ts'
import { contasDoMes } from './dominio/contas.ts'
import { diaDeHoje, somarMeses } from './dominio/datas.ts'
import { resumirMes } from './dominio/mes.ts'
import type { Ajustes, Categoria, Data, Mes, Recebido } from './dominio/tipos.ts'

const SEM_AJUSTES: Ajustes = { limiteDiaADia: null, nomes: {} }

/** Executa quando a pessoa volta ao app. No iPhone, ele pode ficar dias aberto. */
function aoVoltar(acao: () => void) {
  const conferir = () => document.visibilityState === 'visible' && acao()
  document.addEventListener('visibilitychange', conferir)
  return () => document.removeEventListener('visibilitychange', conferir)
}

export function useHoje(): Data {
  const [hoje, setHoje] = useState(() => diaDeHoje())
  useEffect(() => aoVoltar(() => setHoje(diaDeHoje())), [])
  return hoje
}

export function useAjustes(): Ajustes {
  return useLiveQuery(() => banco.ajustes.get(UNICA)) ?? SEM_AJUSTES
}

export function useNomeDaCategoria(): (categoria: Categoria) => string {
  const { nomes } = useAjustes()
  return (categoria) => nomes[categoria] ?? categoria
}

/** Tudo o que se sabe de um mês, ou undefined enquanto o banco não responde. */
export function useMes(mes: Mes) {
  return useLiveQuery(async () => {
    const [contas, registros, gastos, ajustes, antigo] = await Promise.all([
      banco.contas.toArray(),
      banco.registros.where('mes').anyOf(mes, somarMeses(mes, 1)).toArray(),
      banco.gastos.where('data').startsWith(mes).toArray(),
      banco.ajustes.get(UNICA),
      banco.historico.get(mes),
    ])
    const doMes = contasDoMes(contas, registros, mes)
    const limiteDiaADia = ajustes?.limiteDiaADia ?? null
    return {
      contas: doMes,
      gastos,
      limiteDiaADia,
      /** Só em um mês anterior ao app, em que o total veio de fora. */
      totalAntigo: antigo?.total ?? null,
      resumo: resumirMes({ mes, contas: doMes, gastos, limiteDiaADia }),
    }
  }, [mes])
}

/** O que a automação entregou e o app não soube ler, do mais antigo ao mais novo. */
export const useRecebidos = (): Recebido[] =>
  useLiveQuery(() => banco.recebidos.orderBy('recebidoEm').toArray()) ?? []

export const useEnvio = () => useSyncExternalStore(ouvirEnvio, lerEnvio)

export const usePendencias = (): number => useLiveQuery(() => banco.pendencias.count()) ?? 0

/** Atualiza ao abrir, ao voltar ao app, quando a internet volta e a cada mudança. */
export function useSincronia(ligada: boolean) {
  const pendencias = usePendencias()

  useEffect(() => {
    if (!ligada) return
    const enviar = () => void enviarAgora()
    enviar()
    window.addEventListener('online', enviar)
    const parar = aoVoltar(enviar)
    return () => {
      window.removeEventListener('online', enviar)
      parar()
    }
  }, [ligada])

  useEffect(() => {
    if (ligada && pendencias > 0) void enviarAgora()
  }, [ligada, pendencias])
}
