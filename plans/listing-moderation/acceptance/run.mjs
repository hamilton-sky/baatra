// Acceptance runner of listing-moderation. Run from anywhere: node plans/listing-moderation/acceptance/run.mjs
// 1. runs the discovery acceptance (it rebuilds server/dist) as a subprocess and folds its nine ids in,
// 2. then runs the seventeen new criteria against the built app, over HTTP and in Chromium.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync, readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const here = fileURLToPath(new URL('./', import.meta.url));
process.chdir(fileURLToPath(new URL('../../../', import.meta.url)));
const require = createRequire(join(process.cwd(), 'package.json'));

const existing = ['local-runtime', 'city-first', 'filtered-search', 'visual-results', 'economic-results',
  'israel-hours', 'city-data-reload', 'resilient-search', 'local-performance'];
const criteria = ['reg-form-mobile-rtl', 'reg-creates-pending', 'reg-server-validation', 'reg-image-validation',
  'reg-image-privacy', 'pending-stays-private', 'admin-auth-gate', 'admin-queue-detail', 'admin-queue-scale',
  'admin-approve-live', 'admin-reject-reason', 'public-detail', 'search-consistency', 'notify-intents',
  'notify-outage-retry', 'persistence-restart', 'journey-browser'];

const realWrites = {out: process.stdout.write, err: process.stderr.write};
const passed = [];
const failed = [];
let errors = 0;
const outcomes = new Map(criteria.map(id => [id, {ok: 0, failed: 0, errors: 0}]));

// ---- 1. the discovery acceptance, as a subprocess; its FLOW- lines are read, never echoed ----
async function discovery() {
  const child = spawn(process.execPath, ['plans/discovery/acceptance/run.mjs'], {stdio: ['ignore', 'pipe', 'pipe']});
  let accepted;
  const pump = (stream, out) => {
    let buffer = '';
    const line = text => {
      const match = text.match(/^FLOW-ACCEPTANCE (.*)$/);
      if (match) { try { accepted = JSON.parse(match[1]); } catch { /* reported below */ } }
      if (!text.startsWith('FLOW-')) out.write(text + '\n');
    };
    stream.on('data', chunk => {
      buffer += chunk;
      const parts = buffer.split('\n');
      buffer = parts.pop();
      parts.forEach(line);
    });
    stream.on('end', () => { if (buffer) line(buffer); });
  };
  pump(child.stdout, process.stdout);
  pump(child.stderr, process.stderr);
  const code = await new Promise(resolve => child.once('close', resolve));
  if (!accepted || !Array.isArray(accepted.passed) || !Array.isArray(accepted.failed)) {
    errors++;
    console.error('listing-moderation harness: the discovery acceptance printed no FLOW-ACCEPTANCE line (exit ' + code + ')');
    return;
  }
  for (const id of existing) {
    if (accepted.passed.includes(id)) passed.push(id);
    else if (accepted.failed.includes(id)) failed.push(id);
    else { errors++; console.error('listing-moderation harness: the discovery acceptance did not report ' + id); }
  }
}

// ---- 2. the new criteria ----
async function newCriteria() {
  const playwright = require('playwright');
  const browser = await playwright.chromium.launch();
  try {
    const files = readdirSync(here).filter(name => /^(story_\d+_.*|edge_cases)\.test\.mjs$/.test(name)).sort();
    for (const file of files) {
      const {tests} = await import(pathToFileURL(join(here, file)).href);
      for (const {id, name, run} of tests) {
        assert.ok(outcomes.has(id), 'unknown criterion id ' + id + ' in ' + file);
        const outcome = outcomes.get(id);
        let timer;
        try {
          await Promise.race([
            run({browser}),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('test timed out after 240 s')), 240_000); }),
          ]);
          outcome.ok++;
        } catch (error) {
          process.stdout.write = realWrites.out;
          process.stderr.write = realWrites.err;
          if (error instanceof assert.AssertionError) {
            outcome.failed++;
            console.error('FAILED  ' + id + ' | ' + name + '\n        ' + String(error.message).split('\n').slice(0, 4).join('\n        '));
          } else {
            outcome.errors++;
            errors++;
            console.error('ERROR   ' + id + ' | ' + name + '\n        ' + String(error?.stack ?? error).split('\n').slice(0, 6).join('\n        '));
          }
        } finally {
          clearTimeout(timer);
          process.stdout.write = realWrites.out;
          process.stderr.write = realWrites.err;
        }
      }
    }
  } finally { await browser.close(); }
  for (const id of criteria) {
    const {ok, failed: bad, errors: broken} = outcomes.get(id);
    if (broken) continue;
    if (bad || !ok) failed.push(id);
    else passed.push(id);
  }
}

try {
  await discovery();
  if (!existsSync(join(process.cwd(), 'server/dist/server/src/directory-app.js'))) {
    errors++;
    console.error('listing-moderation harness: server/dist/server/src/directory-app.js is missing after the discovery build');
  } else {
    await newCriteria();
  }
} catch (error) {
  errors++;
  console.error(error);
}

const executed = existing.length + criteria.length;
const status = errors ? 'error' : failed.length ? 'failed' : 'passed';
console.log('FLOW-VERIFICATION ' + JSON.stringify({
  status, failure_type: errors ? 'harness' : failed.length ? 'product' : null,
  executed, passed: passed.length, failed: failed.length, skipped: 0, errors,
}));
console.log('FLOW-ACCEPTANCE ' + JSON.stringify({passed, failed}));
process.exitCode = status === 'passed' ? 0 : 1;
