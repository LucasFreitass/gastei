# Decisões técnicas

Cada item traz o que foi escolhido, o motivo e o custo da escolha.

## 1. Três entradas, sem ligação com o banco

Um gasto pode chegar pela automação do iPhone, pela importação da fatura (Excel ou PDF) ou à mão.

**Motivo:** anotar tudo à mão não dura. A automação cobre o dia a dia, a fatura corrige o que faltou, e a entrada manual resolve o resto, como Pix e dinheiro.

**Descartado:** o Open Finance, por meio de um agregador. Ele traria tudo sozinho, mas uma empresa terceira passaria a ler os extratos.

**Custo:** uma compra que a automação não pegar só aparece quando a fatura for importada.

## 2. O que conta em "já gastei"

- Conta fixa entra no dia 1, mesmo antes de paga. Esse dinheiro já está comprometido, e o total não dá saltos no dia do vencimento.
- Compra parcelada conta só a parcela do mês.
- A fatura do cartão não é somada, porque as compras dela já contaram, cada uma no seu dia.
- Assinatura conta como gasto fixo.

O limite vale para o dia a dia, a única parte que ainda dá para mudar no meio do mês. Os avisos saem em 80% e em 100%.

### Em que mês entra uma conta

A conta que vence até o dia 15 fecha o mês anterior: o aluguel que vence em 10 de janeiro é de dezembro, assim como a fatura com as compras de dezembro. A que vence depois do dia 15 é do próprio mês.

**Motivo:** a primeira versão separava as contas pelo mês do vencimento. No uso, a fatura aparecia em um mês e as compras dela em outro, e o mês em que o dinheiro foi gasto parecia vazio.

**Custo:** nos primeiros dias do mês, o que está para vencer fica na tela do mês anterior. Por isso, a tela do mês atual mostra quanto ainda falta pagar do mês que passou.

O banco guarda cada conta pelo mês do vencimento, que não muda. A regra fica só no cálculo, em [`contas.ts`](../src/dominio/contas.ts).

## 3. A fatura casa com os gastos um para um

A mesma compra pode chegar por mais de uma entrada. O app junta as que têm o mesmo valor e até três dias de diferença, sempre uma linha para um gasto.

**Motivo:** comparar só valor e data apagaria compras legítimas, como dois pedágios iguais no mesmo dia. Com o casamento um para um, importar a mesma fatura duas vezes também não cria nada.

**Custo:** uma compra cujo valor mudou entre a autorização e a fatura não casa sozinha. Ela vai para uma lista de conferência.

A lista de conferência só traz o que foi anotado dentro do período da fatura. Os dois últimos dias ficam de fora, porque uma compra recente pode ainda não ter aparecido nela.

### Cada compra sabe em que fatura veio

Ao importar, as compras novas e as que já estavam anotadas ficam ligadas à conta e ao mês da fatura. É o que permite abrir a fatura e ver as compras dela.

Com mais de um cartão, a ligação também evita engano: uma compra de mesmo valor em outra fatura é outra compra, e não a mesma. A exceção é a linha idêntica, com a mesma loja, data e valor. Ela muda de fatura, para corrigir quem importou o arquivo na conta errada.

### A compra aparece na fatura antes do arquivo

A primeira versão só ligava a compra à fatura na importação. No uso, a compra feita há um minuto aparecia em "Onde gastei" e não aparecia na fatura, como se faltasse.

Agora o atalho manda também o nome do cartão, e o app procura a fatura com uma palavra igual no nome: "Azul Visa" é da "Fatura do Azul". À mão, a pessoa escolhe. Na dúvida, o app não adivinha.

- **O mês é uma previsão.** O app supõe que a fatura fecha uma semana antes de vencer. Nas faturas que serviram de base, foram de 7 a 10 dias. Por isso a compra guarda só o cartão, e o mês é calculado na hora.
- **O arquivo tem a palavra final.** Na importação, a compra casa em qualquer mês do mesmo cartão e passa a ter a fatura confirmada.
- **O valor a pagar é o do último arquivo mais as compras que não vieram nele.** Assim, ele acompanha a fatura aberta sem contar nada duas vezes.
- Se a fatura fechada chega sem a compra, ela passa para a seguinte. Se também não vier nessa, deixa de contar, porque foi engano ou é de outro cartão.

**Custo:** perto do fechamento, uma compra pode aparecer por alguns dias na fatura vizinha.

### Parcelas

A fatura traz cada parcela com a data da compra, que pode ser de meses atrás. Quando essa data é de outro mês, a parcela conta no dia 1 do mês da fatura. Parcelas de números diferentes nunca são tratadas como a mesma compra, mesmo com valor igual.

## 4. Dinheiro em centavos inteiros

Em ponto flutuante, `0.1 + 0.2` não dá `0.3`. Todo valor é um inteiro em centavos e só vira texto na tela. Um texto ambíguo é recusado, em vez de virar um palpite.

## 5. Categorias por regra, sem IA

O app reconhece a loja por palavras do nome. Quando a pessoa corrige, a correção passa a valer para aquela loja.

**Motivo:** é previsível, funciona sem internet, não custa nada e não envia os gastos para outro serviço.

### Categorias criadas pela pessoa

Dá para criar uma categoria ao anotar um gasto, ao importar a fatura ou nos ajustes. O gasto guarda o nome original dela, e os ajustes guardam o nome atual. Assim, mudar o nome não mexe nos gastos.

- Escrever "roupas" quando já existe "Roupas" usa a que existe, em vez de criar outra.
- Apagar uma categoria não apaga gastos. Eles passam para "Outros".
- As categorias do app podem mudar de nome, mas não podem ser apagadas, porque as regras das lojas dependem delas.

## 6. Os dados ficam na nuvem, com uma cópia no aparelho

**Motivo:** a automação do iPhone vai rodar com o app fechado, e um app web não recebe dados nessa hora. Ela precisa de um servidor para entregar o gasto. Com a nuvem como fonte principal, o celular e o computador também mostram a mesma coisa.

**Como funciona:** cada mudança é gravada no aparelho e entra em uma fila, na mesma transação. Quando há internet, a fila vai inteira em um pedido, e a resposta traz como tudo ficou. O que foi anotado durante o envio é reaplicado por cima da resposta.

- O banco grava o lote inteiro ou nada, e repetir o envio não muda o resultado. Se a resposta se perder, basta enviar de novo.
- Se dois aparelhos mudarem o mesmo item, vale o último envio.

**Custo:** cada resposta traz todos os dados. Para uma pessoa, são poucas centenas de quilobytes por ano. Se pesar, o próximo passo é trazer só o que mudou.

É o contrário do [Repete](https://github.com/LucasFreitass/repete), em que o aparelho é a fonte principal, porque lá tudo nasce dentro do app.

## 7. A chave da automação só adiciona gastos

A chave fica guardada em um atalho do iPhone, fora do app. Se vazar, permite no máximo criar gastos falsos: não lê, não altera e pode ser trocada sem mexer no login.

O banco guarda só o resumo da chave, então nem quem lê o banco consegue usá-la. Ela aparece uma vez, quando é criada. Há também um limite de textos esperando, para uma chave vazada não encher o banco.

### O servidor guarda o texto, e o app decide

O atalho manda só o texto do aviso, como "R$ 23,45 em Padaria". O servidor não tenta entender. Ao abrir, o app lê os textos que chegaram, anota os que reconhece e mostra os outros em "Para conferir".

**Motivo:** o atalho fica com uma ação só, difícil de errar. A leitura e as categorias continuam em um lugar só, com testes, e melhoram a cada versão sem mexer no iPhone. Um aviso com outro formato espera a pessoa, em vez de sumir ou virar um gasto errado.

**Custo:** o gasto só é classificado quando o app abre.

### O mesmo envio duas vezes

O mesmo texto com menos de um minuto entre os envios entra uma vez só. Duas compras iguais, com mais tempo entre elas, são duas. Se dois aparelhos lerem o mesmo texto ao mesmo tempo, o gasto é um só, porque usa o identificador do texto.

## 8. Nenhum dado real no repositório

Faturas e anotações ficam em `dados-pessoais/`, que o Git ignora, assim como qualquer PDF ou planilha. Os exemplos e os testes usam dados inventados.

## 9. O pagamento guarda o valor pago

Uma conta tem um valor padrão e, em cada mês, pode ter um valor próprio, como a de energia. Ao tocar em "Paguei", o valor é guardado junto. Assim, um reajuste não altera os meses já pagos.

## 10. O isolamento entre contas fica no banco

Cada tabela só libera as linhas do dono, pela segurança por linha do Postgres. A chave que vai no app é pública e, sozinha, não lê nada.

Os testes rodam o mesmo SQL da publicação em um Postgres em memória. Eles conferem que uma pessoa não lê, não altera e não apaga os dados de outra e que, sem entrar na conta, nada responde.

## 11. A demonstração é o próprio app

O endereço com `?demo` abre o app com dados inventados, em um banco local separado e sem nuvem. As datas partem do dia de hoje, e tudo recomeça a cada visita.

## 12. A fatura é lida no aparelho

O arquivo não sai do celular. Só as compras conferidas são gravadas.

**Como funciona:** o tipo do arquivo é reconhecido pelo conteúdo, não pelo nome. Um `.xlsx` é um zip com XML, então basta o fflate para abri-lo. O PDF usa o pdf.js, que é pesado e só carrega na hora de ler uma fatura. O leitor junta os textos pela posição na página, porque um PDF não guarda linhas nem colunas.

**Conferência:** o app soma o que leu e compara com o total da fatura. Se não bater, avisa e mostra a diferença, em vez de gravar um valor errado em silêncio. O CSV não traz o total, então não tem essa conferência.

**Custo:** se o banco mudar o formato do arquivo, o leitor precisa ser ajustado. Os testes montam faturas inventadas em cada formato.

### Nome da loja sem a cidade

Algumas faturas colam a cidade no nome da loja e cortam o texto. O app remove a cidade com a lista de municípios do IBGE, que ocupa 52 KB. Sem isso, a mesma loja em duas cidades viraria duas, e a categoria corrigida em uma não valeria para a outra.

### Sem o menu Compartilhar no iPhone

O ideal seria tocar em "Compartilhar" no app do banco e escolher o Gastei. O Safari não permite que um app web [receba arquivos assim](https://caniuse.com/mdn-manifests_webapp_share_target). Por isso, o arquivo é salvo no aparelho e escolhido dentro do app.

## 13. O gasto dividido guarda o valor inteiro e a minha parte

Um presente de R$ 200,00 dividido meio a meio aparece com R$ 200,00 na fatura e com R$ 100,00 no total do mês.

**Motivo:** a fatura cobra o valor inteiro, e é ele que casa com a linha do arquivo. Mas metade desse dinheiro volta, então não é um gasto meu. Guardar os dois números atende às duas telas sem criar gastos extras.

**Como funciona:** a divisão começa na metade e pode ser mudada. O que falta receber fica em "Vão me devolver", até um toque em "Recebi". Em uma compra parcelada, a parcela seguinte já chega dividida.

**Custo:** o total do mês conta com a devolução antes de ela acontecer. Se a pessoa não pagar, é preciso desfazer a divisão.

## 14. Um gráfico só

A tela "Comparar meses" responde a uma pergunta: este mês está mais caro que o normal? São doze colunas, a linha da média e uma frase com a diferença. Tocar em uma coluna mostra o valor dela.

**Motivo:** um gráfico precisa mostrar algo que o número sozinho não mostra. A divisão por categoria já aparece em barras na lista de gastos, e um segundo gráfico repetiria a informação.

- A média usa só os meses terminados, porque o atual ainda vai crescer.
- As colunas partem do zero. Cortar a base faria uma diferença pequena parecer grande.
- Os valores também estão em uma lista, para quem não consegue ler o gráfico.

### Meses anteriores ao app

Desses meses existe só o total, vindo de anotações antigas. Ele fica em uma tabela separada, que o app lê e não altera. Quando há um total antigo, ele vale no lugar da soma dos gastos, que seria parcial.

## 15. Os avisos saem do servidor, com as regras das telas

Um app web só recebe uma notificação com o app fechado se um servidor enviar. Uma função no Supabase faz isso, em [`src/servidor`](../src/servidor).

**Motivo:** a função usa o mesmo código que calcula o mês e as contas nas telas. Refazer essas contas em SQL criaria duas versões da mesma regra, e um dia elas dariam resultados diferentes.

**Quando sai:** o banco chama a função às 9h, para as contas que vencem hoje ou amanhã, e a cada compra da automação, para o limite. Um gasto anotado à mão ou importado conta no aviso da manhã seguinte, porque a tela já mostrou a situação na hora.

- Tudo o que vence hoje e amanhã vai em uma notificação só.
- Cada aviso é marcado no banco antes de sair, então não se repete. Se nenhum aparelho receber, a marca é desfeita, e a segunda chamada, às 9h30, tenta de novo.
- Mudar o limite recomeça a contagem de 80% e 100%.
- Um problema nos avisos nunca impede a compra de ser anotada.

**Custo:** a função é publicada à parte. Uma mudança nas regras do mês só chega aos avisos depois de publicá-la de novo.

### Sem copiar chaves

O par de chaves que identifica o servidor é criado pela própria função no primeiro uso. O banco prova que é ele com um segredo que também nasce ali. Nenhum dos dois passa pelo app ou pela pessoa que instala.

### O conteúdo vai cifrado

A Apple e o Google entregam a notificação sem conseguir ler. A cifra segue o padrão da web ([RFC 8291](https://www.rfc-editor.org/rfc/rfc8291)) e usa só o que já vem no JavaScript. São cerca de cem linhas, conferidas com o exemplo do próprio padrão.

**Descartado:** a biblioteca testada ainda usava a versão antiga da cifra.

## 16. O que entra usa a estrutura do que sai

Um salário repete todo mês, cai em um dia, pode ter um número certo de parcelas e é confirmado com um toque. É o mesmo que uma conta fixa, então as entradas ficam na mesma tabela, com outro tipo.

**Motivo:** a repetição, as parcelas e o valor diferente em um mês já existiam e já tinham testes. Uma tabela separada repetiria tudo isso.

**Custo:** toda tela que lista contas precisa deixar as entradas de fora. Por isso, a separação fica em um lugar só, em [`contas.ts`](../src/dominio/contas.ts).

- A entrada conta no mês em que cai. A regra do dia 15 vale só para as contas a pagar.
- "Sobra" é o que já foi recebido menos o que já foi gasto. O que ainda vai cair não entra, porque pode não cair.

### A parte separada vira uma conta

Quem guarda ou doa uma porcentagem do que recebe escolhe o nome e quanto. Ao tocar em "Recebi", o app cria a conta com essa parte, que soma no mês e vence no último dia.

O identificador dessa conta é calculado a partir da entrada e do mês. Assim, tocar duas vezes, corrigir o valor ou usar dois aparelhos sem internet nunca cria duas. Desfazer o recebimento apaga a conta, a não ser que ela já tenha sido paga.

## 17. A tela larga reorganiza as mesmas telas

Em um computador, o mês mostra o total, as contas e os gastos lado a lado. É o mesmo endereço, o mesmo código e os mesmos dados, sem uma versão separada.

**Motivo:** duas versões teriam duas listas de defeitos. Quase toda a mudança é CSS, em um bloco só no fim de [`estilo.css`](../src/estilo.css). O React só entra quando algo muda de lugar, como o botão "Anotar gasto", que sai do rodapé e vai para o topo.

- A medida é 60rem. Um celular deitado não chega lá e continua com uma coluna.
- Os blocos que formam as colunas somem no celular com `display: contents`. A mudança foi conferida comparando imagens das telas antes e depois, sem nenhuma diferença.
- A lista de gastos não tem tela própria na tela larga, porque já está ao lado do total. Um link antigo para ela abre o mês.
- Só a lista de gastos rola, com a busca e os filtros fixos em cima. Um mês com muitas compras não empurra o total nem as contas para fora da tela.

**Teclado e mouse:** ao abrir um formulário, o cursor já está no primeiro campo e, ao fechar, o foco volta para o botão. No celular o cursor não entra sozinho, porque o teclado cobriria a folha.

**Defeito achado no caminho:** selecionar um texto com o mouse e soltar fora da janela contava como clique no fundo. Ela fechava e perdia o que estava escrito. Agora só fecha se o clique também começou fora.
