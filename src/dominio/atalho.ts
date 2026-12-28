export type Origem = 'carteira' | 'notificacao'

export const LUGAR_DA_CHAVE = 'COLE_A_CHAVE_AQUI'

const GATILHO: Record<Origem, string> = {
  carteira: 'sempre que eu pagar por aproximação com um cartão da Carteira',
  notificacao:
    'sempre que eu receber uma notificação do app do meu banco com "Compra aprovada" no corpo',
}

/** O app reconhece estes dois formatos em `lerCompra`. */
const TEXTO: Record<Origem, string> = {
  carteira:
    'o valor da transação, a palavra em, o nome do estabelecimento, as palavras no cartão e o nome do cartão, com um espaço entre cada parte',
  notificacao: 'o corpo da notificação recebida',
}

/** O pedido para o app Atalhos montar a automação sozinho. */
export function textoDoAtalho(
  origem: Origem,
  { endereco, apikey }: { endereco: string; apikey: string },
): string {
  return `Crie uma automação que roda ${GATILHO[origem]}. Ela deve rodar imediatamente, sem pedir confirmação e com a tela bloqueada. Use uma única ação, Obter Conteúdo do URL, com:
URL: ${endereco}
Método: POST
Cabeçalho: apikey com o valor ${apikey}
Corpo do Pedido: JSON com dois campos de texto
p_chave: ${LUGAR_DA_CHAVE}
p_texto: ${TEXTO[origem]}
Não faça perguntas, não mostre resultados e não abra nenhum app.`
}
