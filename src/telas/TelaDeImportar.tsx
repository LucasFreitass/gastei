import { type ChangeEvent, useState } from 'react'
import { Link } from 'wouter'
import { Erro } from '../componentes/Campos.tsx'
import { RevisaoDaFatura } from '../componentes/RevisaoDaFatura.tsx'
import type { Fatura } from '../dominio/tipos.ts'
import { ArquivoInvalido } from '../fatura/arquivo.ts'
import { useTelaLarga } from '../ganchos.ts'

export function TelaDeImportar() {
  const larga = useTelaLarga()
  const [fatura, setFatura] = useState<Fatura | null>(null)
  const [lendo, setLendo] = useState(false)
  const [erro, setErro] = useState('')

  async function ler(evento: ChangeEvent<HTMLInputElement>) {
    const campo = evento.target
    const arquivo = campo.files?.[0]
    if (!arquivo) return
    setErro('')
    setLendo(true)
    try {
      // O leitor de PDF é pesado e só é preciso aqui.
      const { lerFatura } = await import('../fatura/ler.ts')
      setFatura(await lerFatura(arquivo))
    } catch (falha) {
      const conhecida = falha instanceof ArquivoInvalido
      setErro(conhecida ? falha.message : 'Não foi possível ler o arquivo. Tente de novo.')
    }
    setLendo(false)
    // Sem isto, escolher o mesmo arquivo de novo não faria nada.
    campo.value = ''
  }

  return (
    <main className={fatura ? 'lado-a-lado' : undefined}>
      <nav className="linha">
        <Link href="/">‹ Voltar</Link>
      </nav>
      {fatura ? (
        <RevisaoDaFatura fatura={fatura} aoTrocar={() => setFatura(null)} />
      ) : (
        <section className="importar">
          <h1>Importar fatura do cartão</h1>
          <p>
            Escolha o arquivo que o app do cartão exporta: Excel, CSV ou PDF, com a fatura aberta ou
            fechada. Você confere tudo antes de gravar.
          </p>
          <label className="botao arquivo">
            <input
              type="file"
              accept=".xlsx,.csv,.pdf"
              disabled={lendo}
              onChange={(evento) => void ler(evento)}
            />
            {lendo
              ? 'Lendo a fatura'
              : larga
                ? 'Escolher ou arrastar o arquivo'
                : 'Escolher arquivo'}
          </label>
          <Erro>{erro}</Erro>
          <p className="apoio">
            O arquivo é lido neste aparelho e não é enviado para lugar nenhum. Importar a mesma
            fatura de novo não repete as compras.
          </p>
        </section>
      )}
    </main>
  )
}
