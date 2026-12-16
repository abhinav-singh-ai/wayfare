import { rmSync } from 'node:fs';
import { defaultDbPath, migrate, openDb } from './index';
import { seed } from './seed';

const command = process.argv[2];
const path = defaultDbPath();

if (command === 'reset') {
  for (const suffix of ['', '-wal', '-shm', '-journal']) rmSync(path + suffix, { force: true });
}

const db = openDb(path);

if (command === 'migrate' || command === 'reset') {
  const applied = migrate(db);
  console.log(applied.length ? `Applied ${applied.length} migration(s): ${applied.join(', ')}` : 'Database is up to date.');
}

if (command === 'seed' || command === 'reset') {
  const counts = seed(db);
  console.log(`Seeded ${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(', ')}.`);
  console.log('Log in as maya@wayfare.dev / wayfare123');
}

if (!['migrate', 'seed', 'reset'].includes(command ?? '')) {
  console.error('Usage: tsx src/db/cli.ts <migrate|seed|reset>');
  process.exit(1);
}
