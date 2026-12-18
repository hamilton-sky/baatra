# Commands: listing-moderation

The real commands for this project, read from `package.json` and `plans/discovery/commands.md`
(the existing verifier `plans/discovery/verify.mjs` is reused, not copied). Approved by a human
when the plan is approved. Workers read this file and must not change it. Every command runs
without asking anything and exits non zero on failure.

Mode: `feature`
Build: `node plans/discovery/verify.mjs build`
Test: `node plans/discovery/verify.mjs test`
Typecheck: `node plans/discovery/verify.mjs typecheck`
Lint: `node plans/discovery/verify.mjs lint`
Smoke: `node plans/discovery/verify.mjs smoke`
Setup: `node plans/discovery/verify.mjs setup`
Run: `npm start`
Check web/: `node plans/discovery/verify.mjs test:web`
Preflight: `node --input-type=module -e 'import{spawnSync as S}from"node:child_process";import{existsSync as E,mkdtempSync as M,rmSync as R}from"node:fs";import{tmpdir as T}from"node:os";import{join as J}from"node:path";import{createServer as C,connect as K}from"node:net";const P=[],F=[];if(!/^v24\./.test(process.version))P.push("Node 24 required, found "+process.version);for(const x of["tsc","vite","eslint"])if(!E("node_modules/.bin/"+x))P.push(x+" missing: run node plans/discovery/verify.mjs setup");if(S("git",["rev-parse","--verify","HEAD"]).status)P.push("git not usable");const D=M(J(T(),"bp-"));try{const{DatabaseSync:Q}=await import("node:sqlite");const q=new Q(J(D,"p.sqlite"));q.exec("PRAGMA journal_mode=WAL;CREATE TABLE a(b BLOB)");q.prepare("INSERT INTO a VALUES(?)").run(new Uint8Array(3));if(q.prepare("SELECT length(b) n FROM a").get().n!==3)P.push("sqlite blob round trip failed");F.push("sqlite="+q.prepare("SELECT sqlite_version() v").get().v);q.close()}catch(x){P.push("sqlite or temp folder: "+x.message)}finally{R(D,{recursive:true,force:true})}try{const s=C(c=>c.end("ok"));await new Promise((a,b)=>{s.once("error",b);s.listen(0,"127.0.0.1",a)});await new Promise((a,b)=>{const c=K(s.address().port,"127.0.0.1",()=>c.end());c.resume();c.once("error",b);c.once("close",a)});await new Promise(a=>s.close(a));F.push("loopback=ok")}catch(x){P.push("loopback: "+x.message)}try{const{chromium:H}=await import("playwright");const b=await H.launch();try{const g=await b.newPage();await g.setContent("<p dir=rtl>x</p>");F.push("chromium="+b.version())}finally{await b.close()}}catch(x){P.push("chromium: "+x.message.split("\n")[0])}if(P.length){console.error("PREFLIGHT FAILED: "+P.join("; "));process.exit(1)}console.log("PREFLIGHT OK "+F.join(" "))'`
Acceptance: `node plans/listing-moderation/acceptance/run.mjs`
Acceptance criteria: reg-form-mobile-rtl, reg-creates-pending, reg-server-validation, reg-image-validation, reg-image-privacy, pending-stays-private, admin-auth-gate, admin-queue-detail, admin-queue-scale, admin-approve-live, admin-reject-reason, public-detail, search-consistency, notify-intents, notify-outage-retry, persistence-restart, journey-browser
Acceptance existing: local-runtime, city-first, filtered-search, visual-results, economic-results, israel-hours, city-data-reload, resilient-search, local-performance
Lanes: `auto`
Shared: package.json, package-lock.json, tsconfig.json, eslint.config.mjs, shared/
Sensitive: server/src/moderation/, server/src/listings/, server/src/notifications/, shared/moderation.ts, web/src/admin/, web/src/pages/Admin.tsx, server/src/directory.service.ts, server/src/directory-app.ts, server/src/app.module.ts, server/src/main.ts
