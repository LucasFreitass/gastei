import { incluirCategoria } from '../dominio/categorias.ts'
import { type Ajustes, type Categoria, SEM_AJUSTES } from '../dominio/tipos.ts'
import { type Banco, type Mudanca, mudar, UNICA } from './banco.ts'

/** O que uma versão antiga do app não gravou fica com o valor padrão. */
export const lerAjustes = async (banco: Banco): Promise<Ajustes> => ({
  ...SEM_AJUSTES,
  ...(await banco.ajustes.get(UNICA)),
})

/** Cria a categoria, ou devolve a que já tem esse nome. */
export async function criarCategoria(banco: Banco, nome: string): Promise<Categoria> {
  const ajustes = await lerAjustes(banco)
  const { nomes, categoria } = incluirCategoria(ajustes.nomes, nome)
  if (nomes !== ajustes.nomes) {
    await mudar(banco, { tabela: 'ajustes', acao: 'gravar', dados: { ...ajustes, nomes } })
  }
  return categoria
}

/** Apaga uma categoria criada pela pessoa. Os gastos dela passam para "Outros". */
export async function apagarCategoria(banco: Banco, categoria: Categoria): Promise<void> {
  const ajustes = await lerAjustes(banco)
  const { [categoria]: _, ...nomes } = ajustes.nomes
  const gastos = await banco.gastos.filter((gasto) => gasto.categoria === categoria).toArray()
  await mudar(
    banco,
    ...gastos.map(
      (gasto): Mudanca => ({
        tabela: 'gastos',
        acao: 'gravar',
        dados: { ...gasto, categoria: 'Outros' },
      }),
    ),
    { tabela: 'ajustes', acao: 'gravar', dados: { ...ajustes, nomes } },
  )
}
