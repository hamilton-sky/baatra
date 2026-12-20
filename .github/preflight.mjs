import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {chromium} from 'playwright';

assert.match(process.version, /^v24\./);
assert.match(execFileSync('npm', ['--version'], {encoding: 'utf8'}), /^11\./);
execFileSync('git', ['merge-base', '--is-ancestor', 'da9c571', 'HEAD']);
const database = new DatabaseSync(':memory:');
database.close();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent('<p dir="rtl">שלום</p>');
  assert.equal(await page.locator('p').getAttribute('dir'), 'rtl');
  console.log('Chromium', browser.version(), 'and SQLite ready');
} finally {
  await browser.close();
}
