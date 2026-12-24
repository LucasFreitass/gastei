# Gastei

An app that tells me, halfway through the month, how much I have already spent and what is still due, without writing everything down by hand. "Gastei" is Portuguese for "I spent".

[Português](README.md) · **English**

[![Verificar](https://github.com/LucasFreitass/gastei/actions/workflows/verificar.yml/badge.svg)](https://github.com/LucasFreitass/gastei/actions/workflows/verificar.yml)

<img src="docs/assets/app.png" alt="Month screen in light and dark mode: total spent, everyday spending against the limit, and the month's bills with a Paid button">

> **Work in progress.** The core rules are done and tested, and the month screen works with made-up data. The app does not save anything yet. See the [status](#status).

## The problem

For years I tracked my spending in `.txt` files, once a month. The total only showed up when the month was already over, too late to change anything.

Gastei starts from two ideas:

- **The answer comes first.** The app opens on how much has been spent so far, fixed bills included.
- **Typing is the exception.** Whenever possible, an expense arrives on its own.

## What it does

| Feature | How it works | Stage |
|---|---|---|
| Month total | Adds up fixed bills, installments and everyday spending. A ruler compares spending with how far into the month you are. | 1 |
| Bills | Amount, due date and one tap on "Paguei" (paid). | 1 |
| Manual entry | Amount and category, for bank transfers, cash or anything that slips through. | 1 |
| Statement import | Reads Excel and PDF, from open or closed statements, without repeating what is already there. | 2 |
| iPhone automation | A card purchase is recorded right away, with the app closed. | 3 |
| Alerts | Due date reminders, and warnings at 80% and 100% of the limit. | 4 |

## The tricky part

The same purchase can arrive from the automation, from the statement and by hand. The app has to merge them without deleting real purchases:

- two identical tolls on the same day are still two;
- importing the same statement twice creates nothing;
- whatever does not match the statement goes to a review list instead of disappearing.

The code is in [`conciliacao.ts`](src/dominio/conciliacao.ts) and the cases are in [`conciliacao.test.ts`](tests/conciliacao.test.ts).

## Planned architecture

```mermaid
flowchart LR
  Shortcut[iPhone automation] -- insert-only key --> API[Server function]
  API --> PG[(Postgres)]
  subgraph Installed app
    UI[React screens] --> Rules[Domain rules]
    UI --> Copy[(Local copy)]
  end
  Statement[Excel or PDF] --> UI
  UI <--> PG
```

| Folder | Contents |
|---|---|
| `src/dominio` | Pure rules: month total, matching, categories and money |
| `src/telas` | React interface |
| `src/dados` | Made-up data, until the database arrives |
| `tests` | Tests for the rules |

**In use:** React, TypeScript, Vite, PWA, Vitest, Biome and GitHub Actions. **Next:** Supabase (Postgres) and Cloudflare Workers.

The reasoning behind each choice is in [Technical decisions](docs/decisoes.md) (in Portuguese).

## Running it

Requires Node 24 or newer.

```bash
npm install
npm run dev
```

The same checks that run on every push:

```bash
npm run lint
npm test
npm run build
```

## Status

- [x] Rules for month total, matching, categories and amount parsing
- [x] Month screen with made-up data
- [ ] **Stage 1:** database, login, fixed bills and manual entry
- [ ] **Stage 2:** Excel and PDF import
- [ ] **Stage 3:** iPhone automation
- [ ] **Stage 4:** due date and limit alerts
- [ ] Public demo

Each stage is described in the [issues](https://github.com/LucasFreitass/gastei/issues).

## Privacy

This repository only has code and made-up data. Statements, real amounts and access keys are never pushed here.

## License

[MIT](LICENSE)
