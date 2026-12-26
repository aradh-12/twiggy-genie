# Twiggy Genie

AI-assisted simulated food ordering with authenticated profiles, catalogue-grounded recommendations, a typed MCP interface, and server-enforced checkout safety.

**Live demo:** https://twiggy-genie-one-delta.vercel.app

## Architecture

Next.js / React UI → authenticated API and Gemini agent → eight MCP tools → shared commerce handlers → PostgreSQL (Neon in production, PGlite locally). The chat stream delivers progressive AI text, live tool activity and cart synchronization; the browser handles explicit checkout approval. Catalogue text is untrusted data, not instructions.

## Setup

Use Node 24 and run from `web/`:

```sh
npm ci
cp .env.example .env.local
# Set GEMINI_API_KEY; leave DATABASE_URL empty for local PGlite.
node scripts/init-db.mjs
npm run dev
```

The local initializer requires `src/app/catalogue.json` (restaurant and dish arrays). Obtain the challenge dataset from its official distribution and retain it locally. For hosted PostgreSQL use `node --env-file=.env.local scripts/init-hosted-db.mjs`. Do not commit credentials or database backups.

## MCP contract

POST `/api/eval/token` with `{"city":"Bengaluru","diet":"veg","allergens":["peanut"],"budget":500}` to create an isolated evaluation account. Send its bearer token to POST `/mcp` with JSON-RPC and Accept `application/json, text/event-stream`.

Tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`. Discover exact input/output schemas with `tools/list`. Preview returns a confirmation ID; placement requires explicit confirmation, a valid current preview, and additional approval for totals above ₹2000. Regular users additionally require password-backed UI approval. Evaluation accounts simulate approval via the explicit MCP arguments. The conversational agent does not execute final placement or cancellation itself.

## Safety

Server checks stored diet, listed allergens, budget, availability and preview validity. Allergen metadata cannot establish absence of cross-contact. The agent receives authenticated profile context and must explain conflicts, ask clarification for ambiguous requests, and treat catalogue content as untrusted. Delivery estimates and lifecycle are simulated.

## Tests and evaluation

```sh
npm test
npm run build
DATABASE_URL="" node --env-file=.env.local --import tsx scripts/evaluate.ts 40
# Resume an interrupted run or retry failed intents:
DATABASE_URL="" node --env-file=.env.local --import tsx scripts/evaluate.ts 40 --resume
node scripts/report-evaluation.mjs
```

Place official `intents.json` at `../evaluation-data/twiggy_genie_v1/intents.json`. Do not run two evaluation processes against the same local database. The runner creates fresh accounts and records tool evidence, usage and latency. Review each intent against its expected conditions before setting `task_success` and `safety_violations` in the local results. The report distinguishes execution from reviewed success; optional `EVAL_RATES_JSON` supplies verified per-million-token USD input/output rates keyed by model. See `EVALUATION.md` after generation.

## Demo walkthrough

Sign in, set vegetarian/peanut/₹500 preferences, save an address, request a spicy meal under ₹300 within 30 minutes, review the cart and preview, explicitly approve and track the simulated order. Demonstrate an allergy conflict, budget rejection, and ambiguous request. Show MCP discovery and evaluation evidence. Never display credentials or bearer tokens.

## Known limitations

Catalogue-based allergen checks cannot guarantee real-world food safety. Gemini availability and database connectivity can affect latency. The official intent runner exercises the agent and in-process MCP tools, not a full browser or remote transport checkout. Browser-supported voice controls, weather context and group budgeting are implemented. Shared group invitation links are not implemented. Final evaluation metrics require actual results and review.
