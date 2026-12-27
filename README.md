# Twiggy Genie

AI-powered food ordering through natural language and
Model Context Protocol (MCP), with catalogue-grounded
recommendations and server-enforced safety.

## Live Demo

- Application: https://twiggy-genie-one-delta.vercel.app
- MCP endpoint: https://twiggy-genie-one-delta.vercel.app/mcp
- Evaluation authentication: POST /api/eval/token

## Features

- 120 restaurants and 3,000 dishes across six cities.
- Authentication, addresses and persistent user preferences.
- Dietary, allergen, budget and availability validation.
- Eight typed MCP tools for food ordering.
- Gemini-powered conversational ordering.
- Progressive AI responses and live tool activity.
- Real-time cart synchronization.
- Explicit checkout confirmation and high-value approval.
- Simulated order lifecycle and live tracking.
- Browser-supported voice input and speech output.
- Hinglish interaction, weather context and group budgeting.

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Backend | Next.js API routes |
| AI | Google Gemini |
| Agent integration | Official MCP SDK |
| Production database | Neon PostgreSQL |
| Local database | PGlite |
| Streaming | Server-Sent Events |
| Deployment | Vercel |

## MCP Tools

| Tool | Purpose |
|---|---|
| search_restaurants | Discover matching restaurants |
| get_menu | Retrieve and filter dishes |
| add_to_cart | Add or update cart items |
| view_cart | Inspect current cart |
| preview_order | Generate confirmation-required preview |
| place_order | Place an explicitly confirmed order |
| track_order | Retrieve order status |
| cancel_order | Cancel an eligible order |

## Safety by Design

Dietary restrictions, listed allergens, budgets,
restaurant availability and checkout confirmation
are enforced by backend commerce handlers.

The AI cannot independently finalize or cancel an
order through Genie's conversational interface.

Catalogue information cannot guarantee absence of
allergen cross-contact.

## Documentation

- [Setup and application guide](web/README.md)
- [System architecture](ARCHITECTURE.md)
- [Evaluation report](web/EVALUATION.md)

## Quick Start

Requires Node.js 24.

Follow the application guide for dataset preparation,
environment configuration and database initialization.

    cd web
    npm ci
    npm run dev

## Validation

The project includes 20 automated tests covering
catalogue filtering and dietary safety rules.

The evaluation runner records official intent results,
tool calls, latency and available model token usage.
Execution completion and task success are reported
separately.

## Limitations

This is a simulated food-commerce application.
Delivery estimates are approximate. Model availability
may affect response latency. Shared group invitation
links are not implemented.

Built for the India AI Accio Job Challenge.

## Evaluation summary

Historical reviewed results:

| Metric | Result |
|---|---|
| Intents evaluated | 25 |
| Task success | 16/25 (64%) |
| Average latency | 12.86 seconds |
| Average tool calls | 2.8 |
| Applied catalogue and cart constraint checks | 0 observed breaches |
| Estimated model cost | USD 0.111542 |

Full safety grading and latest-version evaluation
remain pending. See [evaluation report](web/EVALUATION.md).

## Test access

Browser users can create a fresh test account using
the Sign Up screen and a test-only email and password.

Automated MCP clients can obtain an isolated account
through POST /api/eval/token, as documented in the
[application guide](web/README.md).

## AI usage log

- ChatGPT (including Astra): Requirements analysis,
  implementation assistance, debugging, frontend
  improvements, testing guidance and documentation.
- Google Gemini: Runtime conversational ordering
  and MCP tool selection.
- Developer: Applied changes, ran validation tests,
  configured deployment and reviewed functionality.
