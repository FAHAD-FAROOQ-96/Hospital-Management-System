import { backup, DatabaseSync } from 'node:sqlite';
import { chmod, link, lstat, mkdtemp, rmdir, unlink } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export async function copyDatabase(source, destination) {
  const input = resolve(source);
  const output = resolve(destination);
  if (input === output) throw new Error('Choose a new destination for the backup or restore.');
  if (!(await lstat(input)).isFile()) throw new Error('Choose a regular SQLite database file as the source.');
  const stage = await mkdtemp(join(dirname(output), '.hms-sqlite-'));
  const temp = join(stage, 'copy.db');
  try {
    const database = new DatabaseSync(input, { readOnly: true });
    try {
      await backup(database, temp);
    } finally {
      database.close();
    }
    await chmod(temp, 0o600);
    const check = new DatabaseSync(temp, { readOnly: true });
    try {
      const integrity = check.prepare('PRAGMA integrity_check').all();
      if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok' || check.prepare('PRAGMA foreign_key_check').get()) {
        throw new Error('The database copy failed its integrity checks.');
      }
    } finally {
      check.close();
    }
    await link(temp, output);
  } finally {
    await unlink(temp).catch(error => { if (error.code !== 'ENOENT') throw error; });
    await rmdir(stage);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [source, destination] = process.argv.slice(2);
  if (process.argv.length !== 4) {
    console.error('Usage: node scripts/sqlite-copy.mjs <source.db> <new-destination.db>');
    process.exitCode = 1;
  } else {
    try {
      await copyDatabase(source, destination);
      console.log('Verified SQLite copy written to ' + resolve(destination));
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
