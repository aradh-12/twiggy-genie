# Twiggy Genie architecture

```mermaid
flowchart TD
  UI[Next.js Genie UI] --> Chat[Authenticated chat API / SSE]
  Chat --> Agent[Gemini tool-calling agent]
  Agent --> MCP[Shared MCP server]
  External[External MCP client] --> Remote[Bearer authenticated /mcp]
  Remote --> MCP
  MCP --> Commerce[Commerce handlers and catalogue]
  UI --> Commerce
  Commerce --> DB[(Postgres / local PGlite)]
```

## Trust boundaries

The authenticated user ID scopes carts, addresses, orders and chat history. The catalogue tools return structured fields rather than restaurant descriptions. Treat all returned data as untrusted. Food safety and budget checks are enforced in commerce handlers, not delegated to the model.

Preview creates a database-backed snapshot with cart version, user, address, total and expiry. Placement checks ownership, expiry, consumption, cart version, current prices, restaurant availability and safety constraints. A normal account also requires password-backed approval; evaluation accounts use the simulated MCP confirmation path. High-value orders require additional approval. The model cannot directly place or cancel orders through Genie; this is a deliberate safety boundary and differs from pure chat-only confirmation.

## Evaluation

See [baseline report](web/EVALUATION.md). The 40-intent run is a single-turn agent evaluation, not full browser checkout. Latest changes require retesting. Voice controls use browser speech recognition and synthesis when available; dictated text is reviewed before sending. Browser speech services may process audio externally.
