# Avalan · أفالان

Gift value for Saudi Arabia: one gift made out to a person by name, spent at up to three shops within two years. No fees; Avalan's income is what expires unspent. Arabic first, English throughout.

**This is a sandbox.** Every shop, company and person in it is invented, no payment provider or messaging service is connected, and no money moves. Setting `AVALAN_MODE=live` makes the server refuse to start, because no live provider exists yet. The launch gates are in [docs/PRD.md](docs/PRD.md).

## Run it

Needs Node 22.13 or later.

```sh
npm install
npm run build && npm start     # http://localhost:8787
npm run dev                    # same, with live reload
```

`npm run build:demo` writes `dist-demo/index.html`: the whole product in one file, with the database running inside the browser.

## Look around

| Do this | Where |
|---|---|
| Send a gift | `/`, any name, any `05…` number |
| Read the messages Avalan would have sent, and move the clock | `/sandbox` |
| Open a gift as the recipient | the link in `/sandbox`, then the last 4 digits of the number |
| Shared pot (qattah) | `/q/demo-qattah` |
| Company, till and operations sign-in | `/partners`, one tap each; password `avalan-demo` |

Numbers ending `0000` fail on every channel. Numbers ending `0001` fail on WhatsApp and arrive by SMS.

## Check it

```sh
npm run check                  # types, then unit and API tests
npm run build && npm run e2e   # whole loop in a browser: phone in Arabic, desktop in English, with an accessibility scan of every screen
```

## Find your way

| | |
|---|---|
| [docs/PRD.md](docs/PRD.md) | What it is, for whom, the rules, assumptions and launch gates |
| [docs/USER-STORIES.md](docs/USER-STORIES.md) | US-01 to US-25; test names carry these IDs |
| [docs/FLOWS.md](docs/FLOWS.md) | Gift lifecycle, money movement, failure paths |
| [DESIGN.md](DESIGN.md) | Visual system |
| `.planning/` | GSD project, requirements, roadmap and per-phase records |
| `shared/rules.ts` | Every limit, fee and time window, in one place |
| `server/ledger.ts` | Double-entry ledger and the proof that it matches live gifts and cards |

## The two harnesses

Their installed files are not committed. To put them back:

```sh
npx @opengsd/gsd-core@1.25.0 --claude --local
npx impeccable install
```
