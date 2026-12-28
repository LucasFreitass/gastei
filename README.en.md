# Gastei

An app that tells me, halfway through the month, how much I have already spent and what is still due, without writing everything down by hand. "Gastei" is Portuguese for "I spent".

[Português](README.md) · **English**

[![Verificar](https://github.com/LucasFreitass/gastei/actions/workflows/verificar.yml/badge.svg)](https://github.com/LucasFreitass/gastei/actions/workflows/verificar.yml)

**[Open the demo](https://gastei.lucasfreitass.workers.dev/?demo)**: the real app, in Portuguese, with made-up data and no account. It works on phones and computers, and everything resets on each visit.

<img src="docs/assets/app.png" alt="Three phone screens: the month, with the total and spending against the limit; the form to log an expense; and, in dark mode, expenses by category">

<img src="docs/assets/computador.png" alt="The same screen on a computer, in three columns: total and limit, bills of the month, and the expense list with search">

> **In use, with one part still being tested.** The app already tracks bills and income, records contactless purchases by itself, imports card statements and works on phones and computers, online or offline. The limit alert has arrived in real use, and the due date alert is next. See the [status](#status).

## The problem

For years I tracked my spending in `.txt` files, once a month. The total only showed up when the month was already over, too late to change anything.

Gastei starts from two ideas:

- **The answer comes first.** The app opens on how much has been spent so far, fixed bills included.
- **Typing is the exception.** Whenever possible, an expense arrives on its own.

## What it does

| Feature | How it works | Stage |
|---|---|---|
| Month total | Adds up fixed bills, installments and everyday spending, without counting the card statement twice. | 1 |
| Everyday limit | You choose how much to spend per month beyond what is fixed. A ruler compares spending with how far into the month you are. | 1 |
| Bills | Fixed bills, installment plans and card statements, with the due date, a color to spot each one and one tap on "Paguei" (paid). Bills due early in a month close the previous one. | 1 |
| Where I spent | Every expense of the month, with search and grouping by day, category or store. | 1 |
| Income | Salary, installments and one-off income, with what is left after spending. The app works out the share you set aside from each one and creates the bill. | Extra |
| Manual entry | Amount and category, for bank transfers, cash or anything that slips through. | 1 |
| Offline use | The app opens and records as usual. Changes are sent once the connection is back and show up on your other devices. | 1 |
| Statement import | Reads Excel, CSV and PDF on the device itself, from open or closed statements. You review what is new before saving. | 2 |
| Statement purchases | Tap a statement to see every purchase in it, with search and grouping. A purchase that has just arrived is already there and counts toward the amount due, before the file is imported. | Extra |
| Split expenses | The month total only counts your share. The app lists who still has to pay you back. | Extra |
| Categories | The app picks one from the store name and learns from your corrections. You can add your own. | Extra |
| Month comparison | One chart shows whether the month is above or below average. | Extra |
| [iPhone automation](docs/automacao.md) | A card purchase is recorded right away, with the app closed. Anything it cannot read waits for your review. | 3 |
| Alerts | One notification the day before and on the due date, and another at 80% and 100% of the limit, with the app closed. | 4 |
| Desktop version | At the same address, a wide screen shows the total, the bills and the expenses side by side. You can log an expense with the keyboard alone and drag the statement file in. | 5 |

## The tricky part

The same purchase can arrive from the automation, from the statement and by hand. The app has to merge them without deleting real purchases:

- two identical tolls on the same day are still two;
- importing the same statement twice creates nothing;
- whatever does not match the statement goes to a review list instead of disappearing;
- if the purchases read do not add up to the statement total, the app says so.

The code is in [`conciliacao.ts`](src/dominio/conciliacao.ts) and the cases are in [`conciliacao.test.ts`](tests/conciliacao.test.ts).

## Architecture

```mermaid
flowchart LR
  Shortcut[iPhone automation] -- add only --> PG[(Postgres)]
  subgraph Installed app
    UI[React screens] --> Rules[Domain rules]
    UI <--> Copy[(Local copy)]
  end
  Statement[Excel, CSV or PDF] --> UI
  Copy <-- change queue --> PG
  PG -- every morning and on each purchase --> Alerts[Alerts function]
  Alerts -- encrypted notification --> UI
```

Every change is written to the device first and added to a queue. Once online, the queue goes to Postgres in a single request, which can be repeated without duplicating anything.

Alerts come from a function on the server that uses the same rules as the screens.

| Folder | Contents |
|---|---|
| `src/dominio` | Pure rules: month total, bills, matching, categories and money |
| `src/fatura` | Statement file readers |
| `src/dados` | Local copy, outgoing queue and cloud client |
| `src/telas` and `src/componentes` | React interface |
| `src/servidor` | Function that decides, encrypts and delivers the alerts |
| `supabase/migrations` | Tables, permissions and the sync function |
| `tests` and `e2e` | Tests for the rules, the database and the whole app |

**In use:** React, TypeScript, Vite, PWA, IndexedDB (Dexie), Supabase (Postgres), pdf.js, fflate, Vitest, PGlite, Playwright, Biome and GitHub Actions.

The reasoning behind each choice is in [Technical decisions](docs/decisoes.md) (in Portuguese).

## Running it

Requires Node 24 or newer.

```bash
npm install
npm run dev
```

Add `?demo` to the address to see the app with made-up data, no account needed.

The same checks that run on every push:

```bash
npm run lint
npm test        # rules, sync and database permissions
npm run build
npm run e2e     # the whole app, using the installed Chrome
```

One of the tests records an expense offline, reconnects and checks that it shows up on another device.

### Your own server

1. Create a Supabase project and run the SQL in `supabase/migrations`.
2. Turn off open sign-ups ("Allow new users to sign up") and create your account in the dashboard.
3. Create a `.env.production` file with the project's address and public key:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_KEY=sb_publishable_...
```

4. Publish to Cloudflare with `npm run build` and `npx wrangler deploy`, or connect the repository to a Worker to publish on every push to `main`.
5. For alerts, run `npm run funcao`. In the Supabase dashboard, create a function named `avisos`, paste the contents of `dist-funcao/avisos.js` into it and turn off JWT verification, since the function checks its callers itself. The sending keys are created on first use.

## Status

- [x] Rules for month total, matching, categories and amount parsing
- [x] **Stage 1:** database, login, fixed bills, manual entry and offline use
- [x] **Stage 2:** Excel, CSV and PDF import
- [x] **Extra:** statement purchases, split expenses, custom categories, month comparison and income
- [x] **Stage 3:** iPhone automation
- [ ] **Stage 4:** due date and limit alerts
- [x] **Stage 5:** desktop version
- [x] Publish the app and the demo

Each stage is described in the [issues](https://github.com/LucasFreitass/gastei/issues).

## Privacy

This repository only has code and made-up data. Statements, real amounts and access keys are never pushed here.

## License

[MIT](LICENSE)
