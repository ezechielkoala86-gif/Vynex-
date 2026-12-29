/** Ménage, demandé par la base une fois par heure : elle dit quels fichiers ne servent plus, on les retire du stockage. Sans risque si quelqu'un d'autre l'appelle : rien d'utile n'est jamais dans cette liste. */
// deno-lint-ignore no-explicit-any
export async function tidy(admin: any): Promise<{ retires: number }> {
  const { data, error } = await admin.rpc('old_files'); if (error) { console.error('Ménage', error.message); return { retires: 0 }; }
  const files = (data ?? []) as { bucket: string; name: string }[]; let n = 0;
  for (const bucket of new Set(files.map((f) => f.bucket))) {
    const names = files.filter((f) => f.bucket === bucket).map((f) => f.name);
    for (let i = 0; i < names.length; i += 100) { const r = await admin.storage.from(bucket).remove(names.slice(i, i + 100)); if (r.error) console.error('Ménage', bucket, r.error.message); else n += names.slice(i, i + 100).length; }
  }
  if (n) console.log('Ménage', JSON.stringify({ fichiers: n }));
  return { retires: n };
}
