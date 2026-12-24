# Gastei

App para saber, no meio do mês, quanto já gastei e o que ainda falta pagar, sem precisar anotar tudo à mão.

**Português** · [English](README.en.md)

[![Verificar](https://github.com/LucasFreitass/gastei/actions/workflows/verificar.yml/badge.svg)](https://github.com/LucasFreitass/gastei/actions/workflows/verificar.yml)

<img src="docs/assets/app.png" alt="Tela do mês nos modos claro e escuro: total gasto, ritmo do dia a dia em relação ao limite e contas do mês com o botão Paguei">

> **Em construção.** As regras principais estão prontas e testadas, e a tela do mês funciona com dados fictícios. O app ainda não salva nada. Veja o [andamento](#andamento).

## O problema

Por anos, anotei meus gastos em arquivos `.txt`, uma vez por mês. O total só aparecia quando o mês já tinha acabado, tarde demais para mudar alguma coisa.

O Gastei parte de duas ideias:

- **A resposta vem primeiro.** Ao abrir, o app mostra quanto já foi gasto, contando as contas fixas.
- **Anotar é exceção.** O gasto chega sozinho sempre que possível.

## O que ele faz

| Recurso | Como funciona | Etapa |
|---|---|---|
| Total do mês | Soma contas fixas, parcelas e dia a dia. Uma régua compara o gasto com o ponto do mês em que você está. | 1 |
| Contas a pagar | Valor, vencimento e um toque em "Paguei". | 1 |
| Gasto manual | Valor e categoria, para Pix, dinheiro ou o que escapar. | 1 |
| Importação da fatura | Lê Excel e PDF, com a fatura aberta ou fechada, sem repetir o que já foi anotado. | 2 |
| Automação do iPhone | A compra no cartão é anotada na hora, com o app fechado. | 3 |
| Avisos | Lembra dos vencimentos e avisa em 80% e 100% do limite. | 4 |

## Regras que dão trabalho

A mesma compra pode chegar pela automação, pela fatura e à mão. O app precisa juntar as três sem apagar compras legítimas:

- dois pedágios de mesmo valor no mesmo dia continuam sendo dois;
- importar a mesma fatura duas vezes não cria nada;
- o que não casar com a fatura vai para conferência, em vez de sumir.

O código está em [`conciliacao.ts`](src/dominio/conciliacao.ts), e os casos, em [`conciliacao.test.ts`](tests/conciliacao.test.ts).

## Arquitetura planejada

```mermaid
flowchart LR
  Atalho[Automação do iPhone] -- chave que só adiciona --> API[Função no servidor]
  API --> PG[(Postgres)]
  subgraph App instalado
    UI[Telas em React] --> Regras[Regras do domínio]
    UI --> Copia[(Cópia local)]
  end
  Fatura[Excel ou PDF] --> UI
  UI <--> PG
```

| Pasta | Conteúdo |
|---|---|
| `src/dominio` | Regras puras: total do mês, conciliação, categorias e dinheiro |
| `src/telas` | Interface em React |
| `src/dados` | Dados fictícios, até a chegada do banco |
| `tests` | Testes das regras |

**Em uso:** React, TypeScript, Vite, PWA, Vitest, Biome e GitHub Actions. **Próximos:** Supabase (Postgres) e Cloudflare Workers.

As escolhas e o que foi descartado estão em [Decisões técnicas](docs/decisoes.md).

## Como rodar

Requer Node 24 ou mais novo.

```bash
npm install
npm run dev
```

Verificações, as mesmas que rodam a cada envio:

```bash
npm run lint
npm test
npm run build
```

## Andamento

- [x] Regras de total do mês, conciliação, categorias e leitura de valores
- [x] Tela do mês com dados fictícios
- [ ] **Etapa 1:** banco, login, contas fixas e gasto manual
- [ ] **Etapa 2:** importação de Excel e PDF
- [ ] **Etapa 3:** automação do iPhone
- [ ] **Etapa 4:** avisos de vencimento e de limite
- [ ] Demonstração pública

O detalhe de cada etapa está nas [issues](https://github.com/LucasFreitass/gastei/issues).

## Privacidade

Este repositório tem só código e dados inventados. Faturas, valores reais e chaves de acesso nunca são enviados para cá.

## Licença

[MIT](LICENSE)
