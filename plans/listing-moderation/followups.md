# Follow-ups: listing-moderation

What the run left for later: minor findings of passing reviews, the findings a level 2 ticket passed with after 2 review rounds, and Done when checks this host could not pass. Each is a candidate for a cleanup ticket.

## 01-moderation-contract (left for later)

- 1. minor `shared/moderation.ts` (`offset`): `Number(raw)` for a string accepts `"6e1"`, `"0x3C"`, `"+60"`, `"060"` and `" 60 "`. All of them normalize to 60. The spec says "numeric string 40, 60 or 90". The result is always one of 40, 60 or 90, so it is harmless, but it is looser than the rule. Fix: match `/^\s*(40|60|90)\s*$/` on strings, or compare the trimmed string with `String(candidate)`. (rule: no rule) (pair review reviewer 1)
- 2. minor `shared/moderation.ts` (`city`): the slug check has no length cap. A 100,000-character slug returns ok. The ticket leaves city existence to the server, so it only costs a lookup of an unknown id. Fix: add a cap such as 64 characters, or have the registration endpoint cap it. (no rule) (pair review reviewer 1)
- 3. minor `shared/moderation.ts` (`phone`): the rule "0 plus 8 or 9 digits" accepts `0000000000`, which becomes `+972000000000`. That is not a valid E.164 number, because the national number starts with 0. It follows the spec text literally. Optional fix: require the digit after the 0 to be in [2-9]. Do not do this unless the spec is amended. (no rule) (pair review reviewer 1)
- 4. minor `shared/moderation.ts` (`validateRegistration`): the success branch builds `value` with `Object.fromEntries` and `as unknown as RegistrationFields`. The cast hides any later change to the field set, so TypeScript will not warn if a field is added to `RegistrationFields` but not to `parsed`. Optional fix: build the object field by field. (no rule) (pair review reviewer 1)
