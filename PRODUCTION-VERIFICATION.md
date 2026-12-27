# Production Verification

Date: 26 December 2026

Production URL:
https://twiggy-genie-one-delta.vercel.app

## Connectivity
- Homepage: HTTP 200
- Menu API: HTTP 200
- Unauthenticated MCP access: HTTP 401
- Evaluation token creation: PASS
- Official MCP SDK connection: PASS
- All eight MCP tools discovered with input and output schemas.

## Commerce and Safety
- Peanut allergen rejection: PASS
- Vegetarian restriction: PASS
- Valid cart addition: PASS
- Budget enforcement: PASS
- Cart integrity after rejected mutation: PASS
- Maximum quantity enforcement: PASS
- Mandatory checkout confirmation: PASS
- Confirmed order placement: PASS
- Order tracking: PASS
- Duplicate placement prevention: PASS
- Order cancellation: PASS
- Final cancelled status: PASS

## High-Value Orders and Isolation
A simulated INR 2300 order was used.

- Cart isolation: PASS
- Additional approval requirement: PASS
- Foreign preview rejection: PASS
- Approved high-value placement: PASS
- Foreign order tracking rejection: PASS
- Foreign cancellation rejection: PASS
- Owner cancellation: PASS

## Evaluation
- Official intents attempted: 25
- Completed: 25
- Execution errors: 0
- Conservative manual task success: 16/25 (64%)
- Average latency: 12863.64 ms
- Average tool calls: 2.8

Evaluation combines retained baseline results and targeted retests.
See web/EVALUATION.md for methodology and limitations.

## Limitations
- Complete timed delivery progression was not verified in this production run.
- Full evaluation safety grading remains incomplete.
- Evaluation API cost was not calculated.
- Prompt injection fixture coverage remains incomplete.
- Exact deployed commit was not independently verified.
- All tested orders were simulated evaluation orders.

## Final verification - 27 December 2026

- Latest local TypeScript: passed.
- Automated tests: 20/20 passed.
- Production build: passed (22/22 pages).
- Latest production MCP smoke test: passed.
- Gemini connectivity recovered after HTTP 429.
- Live conversational order preview displayed INR 184
  with confirmation required and no order placed.
- Full updated evaluation and comprehensive safety
  coverage remain incomplete.
