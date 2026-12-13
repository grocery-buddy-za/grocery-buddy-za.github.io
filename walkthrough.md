# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Production Config Guard | `server.ts` | 2092 | `isProd` was declared near the bottom of `startServer()` after being referenced in middleware setup, risking a startup crash in production mode. | High | Fixed | Moved `const isProd = process.env.NODE_ENV === 'production'` to the top of `startServer()` before security middleware runs. |
| Inline Script Execution | `index.html` | 411 | The splash boot script ran inline in HTML, preventing removal of unsafe inline script allowances from Content Security Policy. | Medium | Fixed | Extracted boot splash logic to `public/splash.js` and enforced strict `script-src` without `'unsafe-inline'` or `'unsafe-eval'` in production. |
| Clickjacking & Frame Embedding | `server.ts` | 2122 | Production responses lacked `X-Frame-Options` and CSP `frame-ancestors` restrictions. | Medium | Fixed | Added `frame-ancestors 'self'` in production CSP (`buildCspHeader`) and `X-Frame-Options: SAMEORIGIN`. |
| Origin Checking on Write Routes | `server.ts` | 2230 | Cross-origin browser writes from untrusted origins were allowed when `ALLOWED_ORIGINS` was empty or partially configured. | Medium | Fixed | Updated API CORS middleware to reject untrusted `Origin` headers on write requests with `403`. |
| Unvalidated Feedback & Spam Controls | `server.ts` | 2975 | Feedback relied on external GitHub redirects or lacked unified validation, honeypot filtering, and client/server rate limits. | Medium | Fixed | Kept in-app form with `validateFeedbackPayload`, honeypot spam traps, client & server rate limiting, pre-filled `mailto:` launch with version/device context, and a resilient Copy feedback fallback with graceful degradation. |
| Internal Error Detail Exposure | `server/imageFinderRoutes.ts` | 835 | Raw upstream exception messages could be returned directly in API error responses. | Low | Fixed | Sanitized public error messages through `sanitizePublicErrorMessage` while logging details server-side only. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `.env.example` | Only active runtime secrets (`GEMINI_API_KEY`, `AI_TOKEN_SECRET`, etc.) are declared for server environment variables (`process.env`); no mail transport credentials are needed or stored. |
| HTTPS Redirection & HSTS | `server.ts` | Production non-localhost HTTP requests redirect with `301` to HTTPS and emit `Strict-Transport-Security`. |
| Control-Character Sanitization & Rate Limits | `src/lib/security.ts` | User feedback strips CRLF/control characters (`stripSingleLine`, `stripControlChars`), URL-encodes `mailto:` parameters, and limits bursts via `checkClientFeedbackRateLimit` + Express `/api/feedback` rate limiting. |
| Firebase & Access Rules | `firestore.rules` | Strictly scopes user documents (`users/{uid}`) to authenticated UID ownership (`eslint` check passes with 0 errors). |
| TWA Digital Asset Links | `public/.well-known/assetlinks.json` | Binds `za.co.grocerybuddyza.www.twa` exclusively to the configured SHA-256 signing certificate fingerprint. |

## PoC Verification

### 1. Strict Production CSP & Inline Script Removal

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe inline script allowance in Content Security Policy |
| Impact | Medium |
| Affected File | `index.html:411`, `src/lib/security.ts:127` |
| Test Scenario | Simulated injected `<script>alert(1)</script>` payload in HTML when `NODE_ENV=production` |

#### How It Was Fixed
Moved the splash-screen removal timer out of `index.html` into an external static script (`/splash.js`) and configured `buildCspHeader({isProd: true})` to emit `script-src` without `'unsafe-inline'` or `'unsafe-eval'`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Incoming browser request hits production Express middleware at `server.ts:2122` | `buildCspHeader({isProd: true})` runs |
| 2 | Production branch at `src/lib/security.ts:128` omits `'unsafe-inline'` and `'unsafe-eval'` from `script-src` and appends `frame-ancestors 'self'` | Strict CSP header sent on HTML responses |
| 3 | Any unauthorized inline script injection in the DOM | **Blocked by Browser CSP** |

#### Conclusion
**Fix Verified** - Inline scripts cannot execute under production CSP headers, and normal app scripts load from `'self'`.

---

### 2. Feedback Validation, Honeypot Filtering, Rate Limiting & Safe `mailto:` Encoding

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated feedback input and automated spam submissions |
| Impact | Medium |
| Affected File | `server.ts:2975`, `src/lib/security.ts:70,173`, `src/components/FeedbackSection.tsx` |
| Test Scenario | `POST /api/feedback` with blank payload, honeypot field `website`, and burst >5 requests |

#### How It Was Fixed
Added `validateFeedbackPayload()`, `checkClientFeedbackRateLimit()`, and `buildFeedbackMailtoUrl()` in `src/lib/security.ts`. Input is stripped of control characters, checked against honeypot spam traps (`202` silent ignore), rate-limited on both client and server (`5 req/min`), and encoded safely into a pre-filled `mailto:` link with a clipboard fallback.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/feedback` enters rate limiter (`5/min`) and `validateFeedbackPayload(req.body)` | Rate-limited or validated |
| 2 | Non-empty honeypot `website` returns HTTP `202` immediately without storing | Spam silently dropped |
| 3 | Client prepares encoded `mailto:simphiwe@grocerybuddyza.co.za?subject=Grocery%20Buddy%20ZA%20Feedback&body=...` and Copy fallback inside `try/catch` | **Handled Safely (No Crash / No Error Screen)** |

#### Conclusion
**Fix Verified** - Empty inputs prompt politely, honeypot bots are dropped cleanly, bursts are rate-limited, and mailto/clipboard failures degrade to friendly copy instructions without crashing.

---

### 3. Cross-Origin API Write Rejection

#### Summary
| Field | Value |
|---|---|
| Issue Type | Untrusted browser cross-origin write acceptance |
| Impact | Medium |
| Affected File | `server.ts:2230` |
| Test Scenario | `POST /api/feedback` with `Origin: https://evil.example` |

#### How It Was Fixed
Configured `/api` CORS middleware to allow only known site origins (`CANONICAL_ORIGIN`, `ALLOWED_ORIGINS`, same-origin `Host`, and localhost during local development) and reject untrusted `Origin` headers with `403`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Cross-origin `POST /api/feedback` arrives with `Origin: https://evil.example` | Enters origin validation at `server.ts:2218` |
| 2 | Origin check finds `https://evil.example` absent from `allowedOrigins` | Hits `res.status(403).json({error: 'Origin not allowed.'})` at `server.ts:2230` |
| 3 | Request terminates before reaching route handlers | **Blocked Safely (HTTP 403)** |

#### Conclusion
**Fix Verified** - Cross-origin `POST` from untrusted origins is rejected immediately with HTTP `403`.

---

### 4. Upstream Error Message Redaction

#### Summary
| Field | Value |
|---|---|
| Issue Type | Verbose internal or upstream error text returned to API clients |
| Impact | Low |
| Affected File | `server/imageFinderRoutes.ts:835,906,1072,1169`, `server.ts:282` |
| Test Scenario | Simulated upstream exception containing file paths, stack trace lines, or Bearer/key tokens |

#### How It Was Fixed
All public API error catch blocks normalize error text with `sanitizePublicErrorMessage()`, collapsing stack traces, secrets, and filesystem paths into safe fallback messages.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Route handler catches unexpected upstream or parsing error | Passes error into `sanitizePublicErrorMessage` |
| 2 | `src/lib/security.ts:155` checks for `Error:`/paths/tokens and enforces length bounds | Replaces sensitive text with static fallback string |
| 3 | JSON response returns sanitized string only | **Handled Safely** |

#### Conclusion
**Fix Verified** - Unit tests confirm stack traces and secret-like strings never reach API responses.
