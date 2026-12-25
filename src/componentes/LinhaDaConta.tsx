import { Link } from 'wouter'
import { banco } from '../dados/atual.ts'
import { desfazerPagamento, pagar } from '../dados/contas.ts'
import { desfazerRecebimento, receber } from '../dados/entradas.ts'
import { diaEMes } from '../dominio/datas.ts'
import { formatar } from '../dominio/dinheiro.ts'
import type { ContaDoMes, Data, Mes } from '../dominio/tipos.ts'
import { Selo } from './Selo.tsx'

/** "Vence em 10/01", "Paga em 08/01", "Cai hoje". */
export function prazo({ tipo, vencimento, pagaEm }: ContaDoMes, hoje: Data): string {
  const dia = diaEMes(vencimento)
  if (tipo === 'entrada') {
    if (pagaEm) return `Recebida em ${diaEMes(pagaEm)}`
    if (vencimento === hoje) return 'Cai hoje'
    return vencimento < hoje ? `Era para ${dia}` : `Cai em ${dia}`
  }
  if (pagaEm) return `Paga em ${diaEMes(pagaEm)}`
  if (vencimento === hoje) return 'Vence hoje'
  return `${vencimento < hoje ? 'Venceu' : 'Vence'} em ${dia}`
}

/** O botão de cada lado do dinheiro: a ação, como fica depois e o que faz. */
const BOTAO = {
  pagar: { acao: 'Paguei', feito: 'Paga', fazer: pagar, desfazer: desfazerPagamento },
  receber: { acao: 'Recebi', feito: 'Recebida', fazer: receber, desfazer: desfazerRecebimento },
}

interface Props {
  conta: ContaDoMes
  mes: Mes
  hoje: Data
  aoAbrir: () => void
}

/** Uma conta a pagar ou uma entrada, com o botão que confirma em um toque. */
export function LinhaDaConta({ conta, mes, hoje, aoAbrir }: Props) {
  const { id, nome, tipo, valor, pagaEm, parcela, cor } = conta
  const { acao, feito, fazer, desfazer } = BOTAO[tipo === 'entrada' ? 'receber' : 'pagar']
  const atrasada = tipo !== 'entrada' && !pagaEm && conta.vencimento < hoje

  return (
    <li data-paga={pagaEm !== null} data-atrasada={atrasada}>
      <Selo nome={nome} cor={cor} />
      {tipo === 'fatura' ? (
        <Link href={`/${mes}/fatura/${id}`} className="nome">
          {nome}
          <small>{prazo(conta, hoje)}</small>
          <small className="sublinhado">Ver compras</small>
        </Link>
      ) : (
        <button type="button" className="nome" onClick={aoAbrir}>
          {nome}
          <small>
            {prazo(conta, hoje)}
            {parcela && ` · ${parcela.numero} de ${parcela.total}`}
          </small>
        </button>
      )}
      <span className="valor">{valor > 0 ? formatar(valor) : 'Sem valor'}</span>
      <button
        type="button"
        className="pagar"
        aria-pressed={pagaEm !== null}
        aria-label={`${acao} ${nome}`}
        onClick={() => void (pagaEm ? desfazer(banco, conta) : fazer(banco, conta, hoje))}
      >
        {pagaEm ? feito : acao}
      </button>
    </li>
  )
}
