import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const baseline = 'da9c571';
const roots = ['package.json', 'package-lock.json', '.gitignore', 'eslint.config.mjs',
  'tsconfig.json', 'shared', 'server', 'web', 'tests', 'README.md'];
const commands = ['build', 'test', 'lint', 'typecheck', 'smoke', 'start', 'test:server', 'test:web'];
const mode = process.argv[2];
const planPaths = ['.', ':(exclude)plans/discovery', ':(exclude).feature-flow/state'];

function run(program, args, capture = false) {
  const result = spawnSync(program, args, {
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
  });
  if (result.error || result.status !== 0) {
    throw new Error(`${program} failed: ${result.error?.message ?? result.status ?? result.signal}`);
  }
  return result.stdout?.trim();
}

try {
  if (![...commands, 'setup'].includes(mode)) throw new Error('Unknown verification mode');
  if (!/^v24\./.test(process.version)) throw new Error('Node 24 is required');
  run('git', ['rev-parse', '--verify', `${baseline}^{commit}`], true);
  run('git', ['merge-base', '--is-ancestor', baseline, 'HEAD']);
  const started = roots.some((path) => existsSync(path)) ||
    Boolean(run('git', ['ls-files', '--', ...roots], true)) ||
    Boolean(run('git', ['rev-list', '-1', `${baseline}..HEAD`, '--', ...roots], true));
  if (!started) {
    const diff = run('git', ['diff', '--name-only', baseline, '--', ...planPaths], true);
    const untracked = run('git', ['ls-files', '--others', '--exclude-standard', '--', ...planPaths], true);
    if (diff || untracked) throw new Error('Working tree differs from the approved docs-only baseline');
    if (!existsSync('Docs/bmad/epics.md') || !existsSync('Docs/Technical Specification.md')) {
      throw new Error('Missing required baseline documents');
    }
    if (!['build', 'test', 'lint', 'typecheck', 'smoke', 'setup'].includes(mode)) {
      throw new Error('Requested product command before scaffold');
    }
    console.log('Verified docs-only baseline da9c571');
  } else {
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'));
    for (const name of commands) {
      if (typeof scripts?.[name] !== 'string' || !scripts[name].trim()) {
        throw new Error(`Missing required npm script: ${name}`);
      }
    }
    if (!existsSync('package-lock.json')) throw new Error('Missing lockfile');
    const marker = 'node_modules/.baatra-lock-sha256';
    const lockHash = createHash('sha256').update(readFileSync('package-lock.json')).digest('hex');
    const shimsHealthy = ['tsc', 'vite', 'eslint'].every((tool) => existsSync(`node_modules/.bin/${tool}`));
    if (mode === 'setup' || !shimsHealthy || !existsSync(marker) ||
        readFileSync(marker, 'utf8') !== lockHash) {
      rmSync(marker, { force: true });
      run('npm', ['ci', '--no-audit', '--no-fund']);
      writeFileSync(marker, lockHash);
    }
    if (mode !== 'setup') run('npm', ['run', mode]);
    console.log(`Verified project ${mode}`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
