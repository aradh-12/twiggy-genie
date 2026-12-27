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

See [baseline report](web/EVALUATION.md). The reviewed 25-intent evaluation is a single-turn agent evaluation, not full browser checkout. Latest changes require retesting. Voice controls use browser speech recognition and synthesis when available; dictated text is reviewed before sending. Browser speech services may process audio externally.

## Real-time communication

Genie uses authenticated Server-Sent Events (SSE)
to deliver progressive Gemini-generated text and live
tool execution events. Successful cart additions trigger
cart synchronization during the conversation.
The final response reconciles streamed text and cart state.

Order tracking uses a separate authenticated SSE endpoint.

## Agent reliability

The agent uses bounded retries, model fallback,
read-only tool-result caching and duplicate mutation
protection. Tool execution is bounded to prevent
uncontrolled search loops.

The agent distinguishes explicit spending limits from
saved budgets, checks quantity-dependent costs and
preserves dietary and allergen restrictions.

Catalogue allergen information does not guarantee
absence of cross-contact.

## Conversation memory

Authenticated chat history and saved user preferences
provide context for subsequent requests. Commerce
handlers remain the authoritative source of cart,
profile and order state.

## Deployment

The Next.js application is deployed on Vercel with
PostgreSQL persistence. Local development supports
PGlite. Model credentials and database connection
secrets are configured through environment variables.

## Known limitations

- AI responses remain dependent on model availability.
- Catalogue data cannot guarantee real-world food safety.
- Delivery estimates are approximate.
- Shared group invitation links are not implemented.
- Single-turn evaluation does not establish full
  multi-turn checkout success.

## Data model

| Entity | Responsibility |
|---|---|
| users | Identity, city, diet, allergens and budget |
| sessions | Hashed authentication tokens and expiry |
| addresses | User-owned delivery destinations |
| restaurants | Restaurant catalogue and availability |
| dishes | Restaurant menu, pricing and dietary metadata |
| carts | One versioned cart per user |
| cart_items | Dish selections and quantities |
| order_previews | Validated, expiring checkout snapshots |
| order_approvals | Explicit approval and high-value authorization |
| orders | Confirmed orders and lifecycle status |
| order_items | Order-specific dish and price snapshots |
| chat_messages | Authenticated conversation history |

## Engineering trade-offs

- Shared commerce handlers ensure consistent validation
  across the web application and external MCP clients.
- Versioned previews protect against stale checkout data.
- Backend validation adds processing overhead but prevents
  unauthorized or unsafe cart mutations.
- Gemini availability affects conversational performance.
  The independent commerce and MCP interfaces remain usable.
- Delivery tracking is simulated and ETA values are estimates.
