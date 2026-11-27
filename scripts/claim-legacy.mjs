#!/usr/bin/env node
// Moves the sheets and Masses created before accounts existed (owner "legacy",
// migration 0002) to a real account. Usage:
//   npm run db:claim-legacy -- you@example.com            (local dev database)
//   npm run db:claim-legacy -- you@example.com --remote   (production)
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const remote = args.includes('--remote');
const email = args.find((a) => !a.startsWith('--'))?.trim().toLowerCase();

// Strict check: the value goes into SQL, so no quotes or spaces at all.
if (!email || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) {
  console.error('Informe o email da conta: npm run db:claim-legacy -- voce@exemplo.com [--remote]');
  process.exit(1);
}

const owner = `(SELECT id FROM users WHERE email = '${email}')`;
// If the email has no account the subquery is NULL and NOT NULL aborts both updates.
const sql = `UPDATE sheets SET owner_id = ${owner} WHERE owner_id = 'legacy'; UPDATE masses SET owner_id = ${owner} WHERE owner_id = 'legacy';`;

try {
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'mass-chords', remote ? '--remote' : '--local', '--command', sql], { stdio: 'inherit' });
  console.log(`\nDados anteriores movidos para ${email} (${remote ? 'produção' : 'local'}).`);
} catch {
  console.error(`\nNão foi possível mover. A conta ${email} existe nesse banco?`);
  process.exit(1);
}
