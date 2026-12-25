import { type FormEvent, useState } from 'react'
import { Campo, Erro } from '../componentes/Campos.tsx'
import { banco } from '../dados/atual.ts'
import { desligarAvisos } from '../dados/avisos.ts'
import { esvaziar, UNICA } from '../dados/banco.ts'
import { enviarAgora } from '../dados/envio.ts'
import { entrar, temNuvem } from '../dados/nuvem.ts'

export function FormularioDeEntrada({ aoEntrar }: { aoEntrar?: () => void }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setOcupado(true)
    setErro('')
    try {
      const pessoa = await entrar(email.trim(), senha)
      const anterior = await banco.sessao.get(UNICA)
      // A cópia local é de uma pessoa só. Quem volta à própria conta mantém a fila.
      if (anterior?.pessoa !== pessoa) {
        if (anterior) await desligarAvisos()
        await esvaziar(banco)
      }
      const daMesma = anterior?.pessoa === pessoa ? anterior : { ultimaSincronia: null }
      await banco.sessao.put({ ...daMesma, pessoa, email: email.trim() }, UNICA)
      // Pede ao navegador para não apagar a cópia local por falta de espaço.
      await navigator.storage?.persist?.()
      void enviarAgora()
      aoEntrar?.()
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível entrar.')
      setOcupado(false)
    }
  }

  return (
    <form onSubmit={(evento) => void enviar(evento)}>
      <Campo
        rotulo="E-mail"
        type="email"
        autoComplete="username"
        autoCapitalize="none"
        required
        value={email}
        onChange={(evento) => setEmail(evento.target.value)}
      />
      <Campo
        rotulo="Senha"
        type="password"
        autoComplete="current-password"
        required
        value={senha}
        onChange={(evento) => setSenha(evento.target.value)}
      />
      <Erro>{erro}</Erro>
      <button type="submit" className="botao" disabled={ocupado}>
        {ocupado ? 'Entrando' : 'Entrar'}
      </button>
    </form>
  )
}

export function TelaDeEntrada() {
  return (
    <main className="entrada">
      <h1>
        <mark>Gastei</mark>
      </h1>
      <p>Quanto já foi no mês e o que ainda falta pagar.</p>
      {temNuvem ? (
        <FormularioDeEntrada />
      ) : (
        <p className="apoio">O servidor ainda não foi configurado. O README explica como.</p>
      )}
      <a href="?demo">Ver a demonstração, sem conta</a>
    </main>
  )
}
