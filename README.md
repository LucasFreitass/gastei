# Gastei

App para saber, no meio do mês, quanto já gastei e o que ainda falta pagar, sem precisar anotar tudo à mão.

**Português** · [English](README.en.md)

[![Verificar](https://github.com/LucasFreitass/gastei/actions/workflows/verificar.yml/badge.svg)](https://github.com/LucasFreitass/gastei/actions/workflows/verificar.yml)

**[Abrir a demonstração](https://gastei.lucasfreitass.workers.dev/?demo)**: o app de verdade, com dados inventados e sem conta. Funciona no celular e no computador, e tudo recomeça a cada visita.

<img src="docs/assets/app.png" alt="Três telas no celular: o mês, com o total e o ritmo em relação ao limite; o formulário de anotar um gasto; e, no modo escuro, os gastos por categoria">

<img src="docs/assets/computador.png" alt="A mesma tela em um computador, em três colunas: o total e o limite, as contas do mês e a lista de gastos com busca">

> **Em uso, com uma parte em teste.** O app já controla contas e entradas, anota sozinho as compras por aproximação, importa a fatura do cartão e funciona no celular e no computador, com ou sem internet. Dos avisos, o de limite já chegou no uso real, e falta o de vencimento. Veja o [andamento](#andamento).

## O problema

Por anos, anotei meus gastos em arquivos `.txt`, uma vez por mês. O total só aparecia quando o mês já tinha acabado, tarde demais para mudar alguma coisa.

O Gastei parte de duas ideias:

- **A resposta vem primeiro.** Ao abrir, o app mostra quanto já foi gasto, contando as contas fixas.
- **Anotar é exceção.** O gasto chega sozinho sempre que possível.

## O que ele faz

| Recurso | Como funciona | Etapa |
|---|---|---|
| Total do mês | Soma contas fixas, parcelas e dia a dia, sem contar a fatura de novo. | 1 |
| Limite do dia a dia | Você escolhe quanto quer gastar por mês fora do que é fixo. Uma régua compara o gasto com o ponto do mês em que você está. | 1 |
| Contas a pagar | Contas fixas, parcelamentos e faturas, com vencimento, uma cor para achar rápido e um toque em "Paguei". O que vence no começo do mês fecha o mês anterior. | 1 |
| Onde gastei | Todos os gastos do mês, com busca e grupos por dia, categoria ou loja. | 1 |
| Entradas | Salário, parcelas e extras do mês, com quanto sobra depois dos gastos. O app calcula a parte que você separa de cada entrada e cria a conta. | Extra |
| Gasto manual | Valor e categoria, para Pix, dinheiro ou o que escapar. | 1 |
| Sem internet | O app abre e anota normalmente. As mudanças são enviadas quando a conexão volta e aparecem nos outros aparelhos. | 1 |
| Importação da fatura | Lê Excel, CSV e PDF no próprio aparelho, com a fatura aberta ou fechada. Você confere o que é novo antes de gravar. | 2 |
| Compras da fatura | Toque na fatura para ver cada compra dela, com busca e grupos. A compra que acabou de chegar já aparece e soma no valor a pagar, antes de importar o arquivo. | Extra |
| Gasto dividido | O total do mês conta só a sua parte. O app lista quem ainda vai devolver. | Extra |
| Categorias | O app escolhe pela loja e aprende com a sua correção. Dá para criar as suas. | Extra |
| Comparar meses | Um gráfico mostra se o mês está acima ou abaixo da média. | Extra |
| [Automação do iPhone](docs/automacao.md) | A compra no cartão é anotada na hora, com o app fechado. O que não der para ler espera a sua conferência. | 3 |
| Avisos | Uma notificação na véspera e no dia do vencimento, e outra em 80% e em 100% do limite, com o app fechado. | 4 |
| Versão para computador | No mesmo endereço, a tela larga mostra o total, as contas e os gastos lado a lado. Dá para anotar só com o teclado e arrastar o arquivo da fatura. | 5 |

## Regras que dão trabalho

A mesma compra pode chegar pela automação, pela fatura e à mão. O app precisa juntar as três sem apagar compras legítimas:

- dois pedágios de mesmo valor no mesmo dia continuam sendo dois;
- importar a mesma fatura duas vezes não cria nada;
- o que não casar com a fatura vai para conferência, em vez de sumir;
- se a soma das compras lidas não bater com o total da fatura, o app avisa.

O código está em [`conciliacao.ts`](src/dominio/conciliacao.ts), e os casos, em [`conciliacao.test.ts`](tests/conciliacao.test.ts).

## Arquitetura

```mermaid
flowchart LR
  Atalho[Automação do iPhone] -- só adiciona --> PG[(Postgres)]
  subgraph App instalado
    UI[Telas em React] --> Regras[Regras do domínio]
    UI <--> Copia[(Cópia local)]
  end
  Fatura[Excel, CSV ou PDF] --> UI
  Copia <-- fila de mudanças --> PG
  PG -- toda manhã e a cada compra --> Avisos[Função de avisos]
  Avisos -- notificação cifrada --> UI
```

Toda mudança é gravada primeiro no aparelho e entra em uma fila. Com internet, a fila vai para o Postgres em um pedido só, que pode ser repetido sem duplicar nada.

Os avisos saem de uma função no servidor, que usa as mesmas regras das telas.

| Pasta | Conteúdo |
|---|---|
| `src/dominio` | Regras puras: total do mês, contas, conciliação, categorias e dinheiro |
| `src/fatura` | Leitura dos arquivos de fatura |
| `src/dados` | Cópia local, fila de envio e conversa com a nuvem |
| `src/telas` e `src/componentes` | Interface em React |
| `src/servidor` | Função que decide, cifra e entrega os avisos |
| `supabase/migrations` | Tabelas, permissões e a função de sincronização |
| `tests` e `e2e` | Testes das regras, do banco e do app inteiro |

**Em uso:** React, TypeScript, Vite, PWA, IndexedDB (Dexie), Supabase (Postgres), pdf.js, fflate, Vitest, PGlite, Playwright, Biome e GitHub Actions.

As escolhas e o que foi descartado estão em [Decisões técnicas](docs/decisoes.md).

## Como rodar

Requer Node 24 ou mais novo.

```bash
npm install
npm run dev
```

Abra o endereço com `?demo` no fim para ver o app com dados inventados, sem conta.

Verificações, as mesmas que rodam a cada envio:

```bash
npm run lint
npm test        # regras, sincronização e permissões do banco
npm run build
npm run e2e     # app inteiro, com o Chrome instalado
```

Um dos testes anota um gasto sem internet, reconecta e confere se ele aparece em outro aparelho.

### Servidor próprio

1. Crie um projeto no Supabase e rode o SQL de `supabase/migrations`.
2. Desligue o cadastro aberto ("Allow new users to sign up") e crie a sua conta pelo painel.
3. Crie o arquivo `.env.production` com o endereço e a chave pública do projeto:

```bash
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_KEY=sb_publishable_...
```

4. Publique na Cloudflare com `npm run build` e `npx wrangler deploy`, ou ligue o repositório a um Worker para publicar a cada envio à `main`.
5. Para os avisos, rode `npm run funcao`. No painel do Supabase, crie uma função chamada `avisos`, cole nela o conteúdo de `dist-funcao/avisos.js` e desligue a verificação de JWT, porque a própria função confere quem chama. As chaves de envio são criadas no primeiro uso.

## Andamento

- [x] Regras de total do mês, conciliação, categorias e leitura de valores
- [x] **Etapa 1:** banco, login, contas fixas, gasto manual e uso sem internet
- [x] **Etapa 2:** importação de Excel, CSV e PDF
- [x] **Extra:** compras de cada fatura, gasto dividido, categorias próprias, comparação de meses e entradas
- [x] **Etapa 3:** automação do iPhone
- [ ] **Etapa 4:** avisos de vencimento e de limite
- [x] **Etapa 5:** versão para computador
- [x] Publicação do app e da demonstração

O detalhe de cada etapa está nas [issues](https://github.com/LucasFreitass/gastei/issues).

## Privacidade

Este repositório tem só código e dados inventados. Faturas, valores reais e chaves de acesso nunca são enviados para cá.

## Licença

[MIT](LICENSE)
