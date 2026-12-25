import { type FormEvent, useState } from 'react'
import { banco } from '../dados/atual.ts'
import { mudar } from '../dados/banco.ts'
import { mesDaUltimaParcela, mesDoVencimento, parcelaNoMes } from '../dominio/contas.ts'
import { dataNoMes, diaEMes, nomeDoMes } from '../dominio/datas.ts'
import type { Conta, Mes } from '../dominio/tipos.ts'
import { useHoje } from '../ganchos.ts'
import { Campo, CampoDeValor, Erro, Escolha, SEM_VALOR } from './Campos.tsx'
import { Confirmar, Folha } from './Folha.tsx'
import { EscolhaDeCor } from './Selo.tsx'

const TIPOS: { valor: Conta['tipo']; texto: string }[] = [
  { valor: 'fixa', texto: 'Conta fixa' },
  { valor: 'fatura', texto: 'Fatura do cartão' },
]

interface Props {
  conta?: Conta
  /** Mês aberto na tela: é nele que uma conta nova começa. */
  mes: Mes
  aoFechar: () => void
}

export function FormularioDeConta({ conta, mes, aoFechar }: Props) {
  const parcelaAtual = conta ? parcelaNoMes(conta, mesDoVencimento(conta.dia, mes)) : null
  const [nome, setNome] = useState(conta?.nome ?? '')
  const [tipo, setTipo] = useState<Conta['tipo']>(conta?.tipo ?? 'fixa')
  const [valor, setValor] = useState(conta?.valor || null)
  const [dia, setDia] = useState(conta ? String(conta.dia) : '')
  const [parcelada, setParcelada] = useState(parcelaAtual !== null)
  const [numero, setNumero] = useState(String(parcelaAtual?.numero ?? 1))
  const [total, setTotal] = useState(String(parcelaAtual?.total ?? ''))
  const [cor, setCor] = useState(conta?.cor ?? null)
  const [erro, setErro] = useState('')
  const [confirmando, setConfirmando] = useState<'encerrar' | 'apagar' | null>(null)
  const esteMes = nomeDoMes(mes, useHoje())
  const vence = mesDoVencimento(Number(dia), mes)
  const diaValido = Number(dia) >= 1 && Number(dia) <= 31

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    // A fatura pode começar em zero, porque o valor só se sabe no fechamento.
    if (tipo === 'fixa' && !valor) return setErro(SEM_VALOR)
    const parcela = { numero: Number(numero), total: Number(total) }
    if (parcelada && parcela.numero > parcela.total) {
      return setErro('A parcela deste mês não pode passar do total.')
    }

    await mudar(banco, {
      tabela: 'contas',
      acao: 'gravar',
      dados: {
        id: conta?.id ?? crypto.randomUUID(),
        nome: nome.trim(),
        tipo,
        valor: valor ?? 0,
        dia: Number(dia),
        desde: conta?.desde ?? vence,
        ate: parcelada
          ? mesDaUltimaParcela(vence, parcela)
          : conta?.parcelas
            ? null
            : (conta?.ate ?? null),
        parcelas: parcelada ? parcela.total : null,
        cor,
      },
    })
    aoFechar()
  }

  async function encerrar(existente: Conta) {
    // Encerrada antes do fim, deixa de ser um parcelamento.
    const ate = mesDoVencimento(existente.dia, mes)
    const dados: Conta = { ...existente, ate, parcelas: null }
    await mudar(banco, { tabela: 'contas', acao: 'gravar', dados })
    aoFechar()
  }

  async function apagar({ id }: Conta) {
    await mudar(banco, { tabela: 'contas', acao: 'apagar', dados: { id } })
    aoFechar()
  }

  if (conta && confirmando === 'encerrar') {
    return (
      <Confirmar
        titulo={`Encerrar ${conta.nome}?`}
        texto={`O último mês desta conta será ${esteMes}. Os meses anteriores continuam iguais.`}
        acao="Encerrar conta"
        aoConfirmar={() => void encerrar(conta)}
        aoFechar={() => setConfirmando(null)}
      />
    )
  }
  if (conta && confirmando === 'apagar') {
    return (
      <Confirmar
        titulo={`Apagar ${conta.nome}?`}
        texto="A conta e todos os pagamentos dela somem de todos os meses. Não dá para desfazer."
        acao="Apagar conta"
        aoConfirmar={() => void apagar(conta)}
        aoFechar={() => setConfirmando(null)}
      />
    )
  }

  return (
    <Folha titulo={conta ? 'Editar conta' : 'Nova conta'} aoFechar={aoFechar}>
      <form onSubmit={(evento) => void salvar(evento)}>
        <Escolha rotulo="Tipo" nome="tipo" opcoes={TIPOS} escolhida={tipo} aoEscolher={setTipo} />
        {tipo === 'fatura' && (
          <p className="apoio">
            Aparece no que falta pagar, mas não soma no total do mês, porque as compras do cartão já
            contam.
          </p>
        )}
        <Campo
          rotulo="Nome"
          required
          maxLength={60}
          value={nome}
          onChange={(evento) => setNome(evento.target.value)}
        />
        <div className="dupla">
          <CampoDeValor
            rotulo="Valor por mês"
            required={tipo === 'fixa'}
            valor={valor}
            aoMudar={setValor}
          />
          <Campo
            rotulo="Vence no dia"
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            required
            value={dia}
            onChange={(evento) => setDia(evento.target.value)}
          />
        </div>
        {diaValido && (
          <p className="apoio">
            A conta de {esteMes} vence em {diaEMes(dataNoMes(vence, Number(dia)))}.
          </p>
        )}
        <label className="marcar">
          <input
            type="checkbox"
            checked={parcelada}
            onChange={(evento) => setParcelada(evento.target.checked)}
          />
          <span>É um parcelamento</span>
        </label>
        {parcelada && (
          <div className="dupla">
            <Campo
              rotulo={`Parcela de ${esteMes}`}
              type="number"
              inputMode="numeric"
              min={1}
              required
              value={numero}
              onChange={(evento) => setNumero(evento.target.value)}
            />
            <Campo
              rotulo="Total de parcelas"
              type="number"
              inputMode="numeric"
              min={2}
              max={600}
              required
              value={total}
              onChange={(evento) => setTotal(evento.target.value)}
            />
          </div>
        )}
        <EscolhaDeCor nome={nome} cor={cor} aoEscolher={setCor} />
        <Erro>{erro}</Erro>
        <button type="submit" className="botao">
          Salvar conta
        </button>
        {conta && (
          <div className="linha">
            <button type="button" className="discreto" onClick={() => setConfirmando('encerrar')}>
              Encerrar conta
            </button>
            <button
              type="button"
              className="discreto apagar"
              onClick={() => setConfirmando('apagar')}
            >
              Apagar conta
            </button>
          </div>
        )}
      </form>
    </Folha>
  )
}
