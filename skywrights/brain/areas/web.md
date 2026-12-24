---
type: area
title: Web (React page, routing, styles)
description: Read before you add a page, a screen state or styles in web/.
files: web/src/main.tsx; web/src/routes.ts; web/src/App.tsx; web/src/Results.tsx; web/src/pages/Register.tsx; web/src/categories.tsx
sources: plans/listing-moderation/spec.md; plans/listing-moderation/map.md; plans/discovery/spec.md; plans/listing-moderation/learnings.md; e266592
---
A Vite React single page, client-rendered, served by the Nest app from `web/dist`.
The browser only calls relative `/api/...` paths on the same origin
(see [the stack decision](../decisions/stack-and-same-origin.md)).

Routing has no router library (listing-moderation spec, "Routing without a router"):
- `routes.ts` maps `location.pathname` to a page name.
- `main.tsx` loads `./pages/<Name>.tsx` with `import.meta.glob`, which is lazy:
  each page is its own chunk, so the discovery bundle does not grow.
- A page file default-exports a component that takes `{ id? }` (map.md, ticket 09).
- Anything that is not a page route renders `App` (the discovery home).
- The server must also serve the HTML shell for the new path (see [server](server.md)).

Discovery home (`App.tsx`, `Results.tsx`): city first, then category, keyword and
Open Now. Two result modes, visual (cards) and economic (table, no images); switching
mode never sends a search. The result markup must stay as it is: that is why search
cards have no link to `/listing/:id` (an open question in listing-moderation map.md).
Illustrations are local keys mapped in the browser, never URLs from data.

Styles and text rules from the specs:
- Hebrew, `dir="rtl"`, CSS logical properties only (no physical left/right).
- Classes added by the moderation pages start with `lm-`; the acceptance test
  scans `lm-` rules for physical properties.
- Touch targets at least 44 by 44 px, base font at least 16px, rem units.
- Mixed-direction text (hours, phones) is isolated with `bdi dir="ltr"`.
- At 320px nothing may overflow horizontally; e266592 widened the Hebrew category
  heading for narrow screens.

Browser tests find elements by their Hebrew accessible names, listed in the
listing-moderation spec ("Hebrew strings the browser tests rely on"). Changing a label
or message breaks tests. The admin page keeps the token in `sessionStorage` only
and sends it as a bearer header (`web/src/admin/admin-api.ts`, Protected).
