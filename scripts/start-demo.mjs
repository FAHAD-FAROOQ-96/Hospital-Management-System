import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { demoConfig } from './demo-config.mjs';

const require = createRequire(import.meta.url);
const env = { ...process.env, NODE_ENV: 'production' };
env.BETTER_AUTH_URL ||= env.RENDER_EXTERNAL_URL;
demoConfig(env);
if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32 || !env.BETTER_AUTH_URL || !URL.canParse(env.BETTER_AUTH_URL)) {
  throw new Error('Set the app origin and an authentication secret of at least 32 characters.');
}
const url = new URL(env.BETTER_AUTH_URL);
if (url.href !== url.origin + '/' || (url.protocol !== 'https:' &&
    !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
  throw new Error('Use the app’s HTTPS origin or local HTTP for the demo.');
}
for (const [file, args] of [
  [require.resolve('prisma/build/index.js'), ['migrate', 'deploy']],
  ['scripts/seed-demo.mjs', []],
  ['scripts/configure-facility.mjs', []],
]) {
  const result = spawnSync(process.execPath, [file, ...args], { env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
const app = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '--hostname',
  env.HMS_LISTEN_HOST || '0.0.0.0', '--port', env.PORT || url.port || '3000'], { env, stdio: 'inherit' });
app.on('error', error => { console.error(error.message); process.exitCode = 1; });
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.kill(signal));
app.on('exit', (code, signal) => { process.exitCode = code ?? (signal ? 0 : 1); });
