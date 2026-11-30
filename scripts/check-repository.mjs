import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';

const files = execFileSync('git', ['ls-files', '-z']).toString().split('\0').filter(Boolean);
const forbidden = files.filter(file =>
  /(^|\/)(\.env($|\.)|\.data\/|\.tools\/|node_modules\/)/.test(file) && file !== '.env.example' ||
  /\.(sqlite(?:-wal|-shm)?|p8|p12|pem|key|mobileprovision|ipa)$/i.test(file)
);
if (forbidden.length) throw Error('Private/generated files are tracked: ' + forbidden.join(', '));
for (const file of ['package.json', 'mobile/package.json', 'packages/ui/package.json']) {
  const pkg = JSON.parse(readFileSync(file, 'utf8'));
  for (const value of Object.values({ ...pkg.dependencies, ...pkg.devDependencies })) {
    if (!value.startsWith('file:')) continue;
    const target = resolve(file, '..', value.slice(5));
    const local = relative(process.cwd(), target);
    if (isAbsolute(local) || local.startsWith('..') || !existsSync(target)) throw Error('Nonportable local dependency in ' + file);
  }
}
if (JSON.parse(readFileSync('packages/ui/package.json', 'utf8')).name !== '@bridge/ui') throw Error('Unexpected shared UI package');
if (!existsSync('.env.example')) throw Error('Missing non-secret setup template');
for (const file of ['public/fonts/OFL.txt', 'mobile/assets/fonts/OFL.txt']) {
  if (!readFileSync(file, 'utf8').includes('SIL OPEN FONT LICENSE')) throw Error('Missing font redistribution notice');
}
console.log('Tracked-file hygiene, portable local dependencies and font notices passed.');
