# Automação do iPhone

Um atalho envia cada compra no cartão para o Gastei, com o app fechado. O app abre e o gasto já está lá.

## Qual aviso usar

| Aviso | O que pega | Requisito |
|---|---|---|
| **Carteira** | Pagamentos por aproximação feitos com o iPhone | Cartão na Carteira |
| **Aviso do banco** | Toda compra que o app do banco avisar | iOS 27 |

Use só um. Com os dois ligados, a mesma compra entraria duas vezes.

## Configurar

No Gastei, abra **Ajustes → Automação do iPhone**:

1. Copie o texto do atalho e cole na descrição de um atalho novo, no app Atalhos. O iPhone monta a automação.
2. Crie a chave, copie e cole no lugar de `COLE_A_CHAVE_AQUI`.
3. Toque em ▶ no atalho e escolha **Sempre Permitir** quando ele pedir para se conectar. Faça isso antes da primeira compra, porque com a tela bloqueada não dá para responder.

O teste deixa um aviso sem valor nem loja em **Para conferir**, na tela do mês. Toque em **Conferir** e depois em **Não é um gasto**.

### Montar à mão

Se o Atalhos não tiver o campo de descrição, crie a automação com o gatilho escolhido e uma única ação, **Obter Conteúdo do URL**:

| Campo | Valor |
|---|---|
| URL | `https://SEU-PROJETO.supabase.co/rest/v1/rpc/anotar` |
| Método | POST |
| Cabeçalho `apikey` | A chave pública do projeto (`sb_publishable_...`) |
| Corpo do Pedido | JSON |
| `p_chave` (texto) | A chave criada no Gastei |
| `p_texto` (texto), na Carteira | `[Valor] em [Estabelecimento] no cartão [Cartão]`, com as variáveis da transação |
| `p_texto` (texto), no aviso do banco | `[Corpo]`, com a variável da notificação |

Deixe a automação ligada, sem confirmação antes de executar e com permissão para rodar com a tela bloqueada. No aviso do banco, adicione um filtro para o corpo conter "Compra aprovada". Assim, as outras notificações do banco não são enviadas.

## Compra na fatura certa

O app procura a fatura pelo nome do cartão. O nome da conta no Gastei precisa ter uma palavra igual: o cartão "Azul Visa" é da "Fatura do Azul". Com um cartão só, "Fatura do cartão" também funciona.

Se nenhuma fatura combinar, o gasto é anotado do mesmo jeito. Toque nele e escolha em **Em qual fatura vem**.

**O atalho é de antes desta opção?** Ele continua funcionando, mas não diz o cartão. No campo `p_texto`, depois da variável do estabelecimento, escreva ` no cartão ` e insira a variável do cartão.

## Se a compra não aparecer

- **A tela da automação diz "Esperando a primeira compra":** o atalho não chegou ao servidor. Toque em ▶ nele. Se nada mudar, confira a chave e o endereço.
- **O atalho funciona no ▶, mas não quando chega o aviso do banco:** veja se o app do banco está com **Exigir Face ID** ligado (segure o ícone na Tela de Início). Há [relatos](https://notikeep.app/en/ios-27-notification-automation-not-working/) de que o iPhone não entrega as notificações desses apps ao Atalhos.
- **O aviso caiu em "Para conferir":** o texto tem um formato que o app não conhece. Complete e salve.
- **Sem internet na hora da compra:** o envio se perde. A compra entra quando a fatura for importada.

## Segurança

A chave só adiciona textos. Ela não lê nem altera nada. Se desconfiar que vazou, toque em **Trocar a chave**: a antiga para de valer na hora.
