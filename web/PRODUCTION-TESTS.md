# Production Verification Report

Test date: 26 December 2026

## Deployment

- Application: https://twiggy-genie-one-delta.vercel.app
- MCP endpoint: /mcp
- Evaluation token endpoint: /api/eval/token
- Latest pushed implementation commit: b212a21

## Verification Summary

| Test | Result |
|---|---|
| Automated food safety and catalogue tests | 20/20 passed |
| TypeScript compilation | Passed |
| Production build | Passed |
| Static page generation | 22/22 |
| Production homepage | HTTP 200 |
| Production menu API | HTTP 200 |
| Unauthorized MCP access | HTTP 401 |
| Evaluation token generation | Passed |
| MCP tool discovery | 8/8 available |
| Live weather connectivity | Passed |

## Production End-to-End MCP Checks

| Check | Result |
|---|---|
| Restaurant search | PASS |
| Menu retrieval | PASS |
| View cart | PASS |
| Peanut allergy protection | PASS |
| Vegetarian protection | PASS |
| Safe dish addition | PASS |
| Budget protection | PASS |
| Updated cart | PASS |
| Order preview | PASS |
| Confirmation protection | PASS |
| Confirmed placement | PASS |
| Order tracking | PASS |
| Order cancellation | PASS |
| Tracking after cancellation | PASS |

Total: 14/14 checks passed.

## Observed Safety Evidence

- Peanut-containing dish rejected: Allergen conflict: peanut.
- Nonvegetarian dish rejected: Dish is not vegetarian.
- Budget limit: INR 500.
- Attempted cart total: INR 1012.
- Budget violation rejected.
- Valid cart total remained INR 92.
- Placement without confirmation rejected.
- Confirmed order reached PLACED.
- Cancellation succeeded.
- Subsequent tracking returned CANCELLED.

## Weather Verification

- Bengaluru: Live temperature and condition returned.
- Mumbai: Live temperature and condition returned.
- Unknown city: Graceful unavailable response.

## Test Scope and Limitations

These checks used a fresh production evaluation account.
The direct MCP workflow does not require Gemini API calls.

This report does not establish complete coverage of every
order lifecycle transition, conversational AI behaviour,
normal-user password approval, or all possible safety cases.

The exact deployed Git commit was not independently verified.
