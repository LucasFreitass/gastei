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

O limite vale para o dia a dia, a única parte que ainda dá para mudar no meio do mês. Os avisos saem em 80% e em 100%.

## 3. A fatura casa com os gastos um para um

A mesma compra pode chegar por mais de uma entrada. O app junta as que têm o mesmo valor e até três dias de diferença, sempre uma linha para um gasto.

**Motivo:** comparar só valor e data apagaria compras legítimas, como dois pedágios iguais no mesmo dia. Com o casamento um para um, importar a mesma fatura duas vezes também não cria nada.

**Custo:** uma compra cujo valor mudou entre a autorização e a fatura não casa sozinha. Ela vai para uma lista de conferência.

## 4. Dinheiro em centavos inteiros

Em ponto flutuante, `0.1 + 0.2` não dá `0.3`. Todo valor é um inteiro em centavos e só vira texto na tela. Um texto ambíguo é recusado, em vez de virar um palpite.

## 5. Categorias por regra, sem IA

O app reconhece a loja por palavras do nome. Quando a pessoa corrige, a correção passa a valer para aquela loja.

**Motivo:** é previsível, funciona sem internet, não custa nada e não envia os gastos para outro serviço.

## 6. Os dados ficam na nuvem, com uma cópia no aparelho (planejado)

**Motivo:** a automação do iPhone roda com o app fechado, e um app web não recebe dados nessa hora. Ela precisa de um servidor para entregar o gasto.

**Como vai funcionar:** o banco na nuvem é a fonte principal. O aparelho guarda os últimos dados para abrir sem internet e envia depois o que foi anotado nesse período.

É o contrário do [Repete](https://github.com/LucasFreitass/repete), em que o aparelho é a fonte principal, porque lá tudo nasce dentro do app.

## 7. A chave da automação só adiciona gastos (planejado)

A chave fica guardada em um atalho do iPhone, fora do app. Se vazar, permite no máximo criar gastos falsos: não lê, não altera e pode ser trocada sem mexer no login.

## 8. Nenhum dado real no repositório

Faturas e anotações ficam em `dados-pessoais/`, que o Git ignora, assim como qualquer PDF ou planilha. Os exemplos e os testes usam dados inventados.
