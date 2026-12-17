import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdtemp,rename,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {snapshot} from './fixture.mjs';
import {localRuntime} from './local_runtime.test.mjs';
import {filteredSearch,israelHours,cityDataReload} from './search_api.test.mjs';
import {cityFirst,visualResults,economicResults,resilientSearch,localPerformance} from './browser_discovery.test.mjs';

process.chdir(fileURLToPath(new URL('../../../',import.meta.url)));
const require = createRequire(join(process.cwd(),'package.json'));
const criteria = [
  ['local-runtime',localRuntime,['package.json','server/src/main.ts']],
  ['city-first',cityFirst,['web/src/App.tsx']],
  ['filtered-search',filteredSearch,['server/src/directory.service.ts'],true],
  ['visual-results',visualResults,['web/src/Results.tsx']],
  ['economic-results',economicResults,['web/src/Results.tsx']],
  ['israel-hours',israelHours,['server/src/israel-hours.ts'],true],
  ['city-data-reload',cityDataReload,['server/data/directory.json','server/src/directory.data.ts']],
  ['resilient-search',resilientSearch,['web/src/App.tsx']],
  ['local-performance',localPerformance,['web/index.html','server/src/directory.service.ts']],
];
const passed = [];
const failed = [];
let errors = 0;
let executed = 0;
const scaffold = ['package-lock.json','shared','server','web','tests',...criteria.flatMap(([, ,paths])=>paths)];

function command(program,args,options={}) {
  const result = spawnSync(program,args,{encoding:'utf8',timeout:180_000,...options});
  if (result.status!==0) throw new Error(program+' '+args.join(' ')+' failed',
    {cause:result.error ?? result.stderr ?? result.status});
  return result.stdout;
}

async function isolated(test) {
  const folder = await mkdtemp(join(tmpdir(),'baatra-acceptance-'));
  const directoryFile = join(folder,'directory.json');
  const replace = async (value) => {
    const staging = directoryFile+'.next';
    await writeFile(staging,typeof value==='string' ? value : JSON.stringify(value));
    await rename(staging,directoryFile);
  };
  try {
    await replace(snapshot());
    return await test({directoryFile,replace,snapshot});
  } finally {await rm(folder,{recursive:true,force:true});}
}

async function withApp(options,test) {
  return isolated(async ({directoryFile}) => {
    const path = join(process.cwd(),'server/dist/server/src/directory-app.js');
    const {createDirectoryApp} = await import(pathToFileURL(path).href);
    const app = await createDirectoryApp({directoryFile,...options});
    try {
      await app.listen(0,'127.0.0.1');
      await test('http://127.0.0.1:'+app.getHttpServer().address().port);
    } finally {await app.close();}
  });
}

async function withServer(directoryFile,test) {
  const child = spawn('npm',['start'],{
    env:{...process.env,PORT:'0',DIRECTORY_FILE:directoryFile},
    detached:true,stdio:['ignore','pipe','pipe'],
  });
  let output = '';
  try {
    const origin = await new Promise((resolve,reject) => {
      const timer = setTimeout(()=>reject(new Error('Server readiness timeout: '+output)),15000);
      const fail = error => {clearTimeout(timer);reject(error);};
      child.once('error',fail);
      child.once('exit',code=>fail(new Error('Server exited '+code+': '+output)));
      for (const stream of [child.stdout,child.stderr]) stream.on('data',chunk => {
        output += chunk;
        const match = output.match(/http:\/\/(?:127\.0\.0\.1|localhost|0\.0\.0\.0|\[::\]):[1-9]\d*/);
        if (match) {clearTimeout(timer);resolve(match[0]);}
      });
    });
    const health = await fetch(origin,{signal:AbortSignal.timeout(5000)});
    if (health.status!==200) throw new Error('Server not ready, root returned '+health.status);
    await health.arrayBuffer();
    await test(origin);
  } finally {
    if (child.pid) {
      try { process.kill(-child.pid,'SIGKILL'); }
      catch (error) {if (error.code!=='ESRCH') throw error;}
    }
  }
}

async function ready(locator) {
  const deadline = performance.now()+3000;
  do {
    const first = locator.first();
    if (await first.count() && (await first.isVisible() ||
        await first.evaluate(element => element.tagName === 'OPTION'))) return;
    await new Promise(resolve => setTimeout(resolve,50));
  } while (performance.now()<deadline);
  assert.fail('Expected DOM element '+locator);
}

try {
  if (!scaffold.some(path=>existsSync(path))) {
    command(process.execPath,['plans/discovery/verify.mjs','test']);
    for (const [id,,paths] of criteria) {
      executed++;
      try {
        assert.deepEqual(paths.filter(path=>!existsSync(path)),[],id);
        passed.push(id);
      } catch (error) {
        failed.push(id);
        console.error(id+' — Acceptance missing: '+error.actual.join(', '));
      }
    }
  } else {
    command(process.execPath,['plans/discovery/verify.mjs','build'],{stdio:'inherit'});
    const playwright = require.resolve.paths('playwright')
      .some(path => existsSync(join(path,'playwright','package.json')))
      ? require('playwright') : require('@playwright/test');
    const {chromium} = playwright;
    const browser = await chromium.launch();
    try {
      for (const [id,test,,serverOnly] of criteria) {
        executed++;
        try {
          if (serverOnly) await test({withApp});
          else await isolated(async options => {
            await withServer(options.directoryFile,async origin => {
              const context = await browser.newContext();
              const httpErrors = [];
              context.on('response',response=> {
                if (response.status()===500) httpErrors.push(response.url());
              });
              try {
                const page = await context.newPage();
                async function chooseCity(page,id) {
                  await ready(page.locator('select option').filter({hasText:snapshot(true).cities.find(city=>city.id===id).name}));
                  await page.locator('select').selectOption(id,{timeout:3000});
                }
                try {await test({...options,origin,page,ready,chooseCity});}
                finally {
                  if (httpErrors.length) throw new Error('Unexpected HTTP 500: '+httpErrors.join(', '));
                }
              } finally {await context.close();}
            });
          });
          passed.push(id);
        } catch (error) {
          if (error instanceof assert.AssertionError) failed.push(id);
          else errors++;
          console.error(id,error);
        }
      }
    } finally {await browser.close();}
  }
} catch (error) {
  errors++;
  console.error(error);
}
const status = errors ? 'error' : failed.length ? 'failed' : 'passed';
console.log('FLOW-VERIFICATION '+JSON.stringify({
  status,failure_type:errors?'harness':failed.length?'product':null,
  executed,passed:passed.length,failed:failed.length,skipped:criteria.length-executed,errors,
}));
console.log('FLOW-ACCEPTANCE '+JSON.stringify({passed,failed}));
process.exitCode = status === 'passed' ? 0 : 1;
