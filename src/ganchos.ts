import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { lerAjustes } from './dados/ajustes.ts'
import { banco } from './dados/atual.ts'
import { renovarAvisos } from './dados/avisos.ts'
import { enviarAgora, lerEnvio, ouvirEnvio } from './dados/envio.ts'
import { listarCategorias } from './dominio/categorias.ts'
import { contasDoMes, entradasDoMes } from './dominio/contas.ts'
import { diaDeHoje } from './dominio/datas.ts'
import { somar } from './dominio/dinheiro.ts'
import { resumirMes } from './dominio/mes.ts'
import {
  type Ajustes,
  type Categoria,
  type Data,
  type Mes,
  type Recebido,
  SEM_AJUSTES,
} from './dominio/tipos.ts'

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
  return useLiveQuery(() => lerAjustes(banco)) ?? SEM_AJUSTES
}

export function useNomeDaCategoria(): (categoria: Categoria) => string {
  const { nomes } = useAjustes()
  return (categoria) => nomes[categoria] ?? categoria
}

/** As categorias que a pessoa pode escolher, na ordem em que aparecem. */
export const useCategorias = (): Categoria[] => listarCategorias(useAjustes().nomes)

/** Tudo o que se sabe de um mês, ou undefined enquanto o banco não responde. */
export function useMes(mes: Mes) {
  return useLiveQuery(async () => {
    const [contas, registros, gastos, semArquivo, ajustes, antigo] = await Promise.all([
      banco.contas.toArray(),
      banco.registros.toArray(),
      banco.gastos.where('data').startsWith(mes).toArray(),
      banco.gastos.filter(({ fatura }) => fatura?.mes === null).toArray(),
      lerAjustes(banco),
      banco.historico.get(mes),
    ])
    const doMes = contasDoMes(contas, registros, mes, semArquivo)
    const { limiteDiaADia } = ajustes
    const entradas = entradasDoMes(contas, registros, mes)
    return {
      contas: doMes,
      /** Sem as faturas, porque as compras delas já estão nos gastos. */
      fixas: doMes.filter(({ tipo }) => tipo === 'fixa'),
      entradas,
      recebido: somar(entradas.filter(({ pagaEm }) => pagaEm)),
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

/** Em um computador ou tablet deitado cabem as colunas. Um celular deitado não chega lá. */
const TELA_LARGA = '(min-width: 60rem)'

function ouvirLargura(avisar: () => void) {
  const largura = window.matchMedia(TELA_LARGA)
  largura.addEventListener('change', avisar)
  return () => largura.removeEventListener('change', avisar)
}

/** Para o que muda de lugar na tela larga. O resto fica no CSS, com a mesma medida. */
export const useTelaLarga = (): boolean =>
  useSyncExternalStore(ouvirLargura, () => window.matchMedia(TELA_LARGA).matches)

export const useEnvio = () => useSyncExternalStore(ouvirEnvio, lerEnvio)

export const usePendencias = (): number => useLiveQuery(() => banco.pendencias.count()) ?? 0

/** Atualiza ao abrir, ao voltar ao app, quando a internet volta e a cada mudança. */
export function useSincronia(ligada: boolean) {
  const pendencias = usePendencias()

  useEffect(() => {
    if (!ligada) return
    const enviar = () => void enviarAgora()
    enviar()
    // Se falhar, tenta de novo na próxima vez que o app abrir.
    renovarAvisos().catch(() => {})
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
