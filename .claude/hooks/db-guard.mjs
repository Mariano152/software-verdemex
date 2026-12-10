// PreToolUse guard: blocks any shell command that could touch the Verdemex database
// (which holds irreplaceable production data) or expose backend secrets.
// Exit code 2 = block the tool call and show the reason to Claude.
let raw = '';
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  let cmd = '';
  try { cmd = String(JSON.parse(raw)?.tool_input?.command || ''); } catch { process.exit(0); }

  const rules = [
    [/npm\s+run\s+migrate/i, 'running migrations'],
    [/migrations[\\/][^\s]*\.js/i, 'running a migration script'],
    [/setup-triggers|check-tables|check-users|test-table/i, 'running a DB utility script'],
    [/\b(psql|pg_dump|pg_restore|supabase)\b/i, 'direct database client'],
    [/\b(DROP\s+(TABLE|SCHEMA|DATABASE|COLUMN|TRIGGER)|TRUNCATE|DELETE\s+FROM|ALTER\s+TABLE|UPDATE\s+\w+\s+SET)\b/i, 'destructive SQL'],
    [/backend.*npm\s+(run\s+dev|start)\b|\bnode\b(?![^|;&]*--check)[^|;&]*server\.js/i, 'starting the backend (it connects to the live DB)'],
    [/(cat|type|more|less|head|tail|Get-Content|gc)\s+[^|;&]*\.env(\s|$)/i, 'reading a secrets .env file'],
    [/supabase-database-backup/i, 'touching the database backup'],
    [/git\s+(reset\s+--hard|clean\s+-\w*f|stash|push|checkout\s+(--\s|\.\s*$|-f)|restore\s)/i, 'destructive or outward git command (would lose uncommitted work)'],
  ];
  // Única excepción autorizada por el dueño (2026-12-09): aplicar UNA migración aditiva nueva
  // (solo CREATE TABLE/INDEX IF NOT EXISTS; el script valida y rechaza DROP/DELETE/UPDATE/ALTER/TRUNCATE).
  // Debe ser exactamente este comando, sin encadenar nada más.
  if (/apply-additive-migration/i.test(cmd)) {
    const exact = /^\s*(cd\s+(\.\/)?backend\s*&&\s*)?node\s+(\.\/)?scripts\/apply-additive-migration\.mjs\s+(--dry-run\s+)?(\.\/)?src\/migrations\/0(4[1-9]|[5-9]\d)_[a-z0-9_]+\.sql\s*$/;
    if (!exact.test(cmd)) {
      process.stderr.write('BLOCKED by db-guard: apply-additive-migration solo se permite como `node scripts/apply-additive-migration.mjs [--dry-run] src/migrations/041_nombre.sql` (sin encadenar otros comandos).');
      process.exit(2);
    }
    process.exit(0);
  }
  for (const [re, why] of rules) {
    if (re.test(cmd)) {
      process.stderr.write(`BLOCKED by db-guard (${why}). The Verdemex DB holds production data: never run migrations, DB scripts, destructive SQL, or the backend server. Verify with lint/build/unit tests instead.`);
      process.exit(2);
    }
  }
  process.exit(0);
});
