import fs from 'node:fs';

const env = Object.fromEntries(fs.readFileSync('.env', 'utf8')
  .split(/\r?\n/)
  .filter((line) => line.startsWith('EXPO_PUBLIC_SUPABASE_URL=') || line.startsWith('EXPO_PUBLIC_SUPABASE_ANON_KEY='))
  .map((line) => { const i = line.indexOf('='); return [line.slice(0, i), line.slice(i + 1).trim().replace(/^['"]|['"]$/g, '')]; }));
const baseUrl = env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!baseUrl || !anonKey) {
  console.log(JSON.stringify({ configured: false }));
  process.exit(2);
}

async function query(label, path) {
  try {
    const response = await fetch(`${baseUrl}/rest/v1/${path}`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, Accept: 'application/json', Prefer: 'count=exact' },
    });
    const raw = await response.text();
    let body;
    try { body = JSON.parse(raw); } catch { body = null; }
    return { label, status: response.status, ok: response.ok, range: response.headers.get('content-range'), rows: Array.isArray(body) ? body.length : null, errorCode: body?.code ?? null, errorMessage: body?.message?.slice(0, 120) ?? null, body };
  } catch (error) {
    return { label, networkBlocked: true, cause: error.cause?.code ?? error.name };
  }
}

const [exerciseResult, versions, categories, muscles, equipment, media] = await Promise.all([
  query('exercises', 'exercises?select=id,slug,name,summary,instructions,exercise_muscles(role,muscle_slug),exercise_equipment(requirement,equipment_slug),exercise_sources(source_name)&publication_status=eq.published&limit=1000'),
  query('versions', 'exercise_catalog_versions?select=version&limit=20'),
  query('categories', 'exercise_categories?select=slug&limit=20'),
  query('muscles', 'muscle_groups?select=slug&limit=100'),
  query('equipment', 'exercise_equipment_catalog?select=slug&limit=100'),
  query('media', 'exercise_media?select=id&limit=1000'),
]);

for (const result of [versions, categories, muscles, equipment, media]) {
  const { body, ...safe } = result;
  console.log(JSON.stringify({ ...safe, values: Array.isArray(body) ? body.map((row) => row.version ?? row.slug) : undefined }));
}
if (!exerciseResult.ok) {
  const { body, ...safe } = exerciseResult;
  console.log(JSON.stringify({ ...safe, errorCode: body?.code ?? null, errorMessage: body?.message?.slice(0, 120) ?? null }));
} else {
  const rows = exerciseResult.body;
  const ids = new Set(rows.map((row) => row.id));
  const slugs = new Set(rows.map((row) => row.slug));
  const weakRecords = rows.filter((row) => !row.id || !row.name || !row.category || !row.exercise_type || !row.summary || !Array.isArray(row.instructions) || row.instructions.length < 3 || !row.exercise_muscles?.length || !row.exercise_equipment?.length || !row.exercise_sources);
  console.log(JSON.stringify({ label: 'exercise_audit', status: exerciseResult.status, count: rows.length, uniqueIds: ids.size, uniqueSlugs: slugs.size, weakRecords: weakRecords.length, first: rows.slice(0, 3).map((row) => ({ slug: row.slug, idValid: /^[0-9a-f-]{36}$/i.test(row.id), muscles: row.exercise_muscles?.length ?? 0, equipment: row.exercise_equipment?.length ?? 0, instructions: row.instructions?.length ?? 0 })) }));
}
