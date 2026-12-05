import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ExerciseCatalogService, ServiceResult } from '../../services/contracts';
import { getSupabaseClient } from '../auth/supabaseClient';
import type { ExerciseCatalogItem, ExerciseCatalogPage } from './types';

const CACHE_KEY = 'benchless.exercise-catalog.v1';
type Row = {
  id: string; slug: string; name: string; category: string; exercise_type: string;
  summary: string | null; instructions: string[] | null; difficulty: string | null;
  movement_pattern: string | null; laterality: string | null; impact_level: string | null;
  exercise_muscles: { role: string; muscle_slug: string }[];
  exercise_equipment: { requirement: string; equipment: { slug: string; name: string } | null }[];
  exercise_sources: { source_name: string; attribution: string | null; license: string | null } | null;
  exercise_media: { uri: string; kind: 'image' | 'video'; alt_text: string | null; attribution: string | null; license: string | null }[];
};

function mapRow(row: Row): ExerciseCatalogItem {
  const source = row.exercise_sources;
  const categoryLabels: Record<string, ExerciseCatalogItem['category']> = {
    'upper-body': 'Upper body', 'lower-body': 'Lower body', core: 'Core',
    'cardio-conditioning': 'Cardio & conditioning', mobility: 'Mobility', 'full-body': 'Full body',
  };
  const typeLabels: Record<string, ExerciseCatalogItem['type']> = {
    strength: 'Strength', cardio: 'Cardio', conditioning: 'Conditioning', mobility: 'Mobility', flexibility: 'Flexibility', plyometric: 'Plyometric',
  };
  const muscleLabels: Record<string, string> = { quadriceps: 'Quadriceps', 'upper-back': 'Upper back', lats: 'Lats', abdominals: 'Abdominals', obliques: 'Obliques', 'lower-back': 'Lower back', 'hip-flexors': 'Hip flexors', glutes: 'Glutes', hamstrings: 'Hamstrings', calves: 'Calves', shoulders: 'Shoulders', chest: 'Chest', triceps: 'Triceps', biceps: 'Biceps', forearms: 'Forearms', 'full-body': 'Full body' };
  return {
    id: row.id, slug: row.slug, name: row.name, category: categoryLabels[row.category] ?? 'Full body',
    type: typeLabels[row.exercise_type] ?? 'Strength', summary: row.summary,
    instructions: row.instructions ?? [], difficulty: row.difficulty as ExerciseCatalogItem['difficulty'],
    movementPattern: row.movement_pattern, laterality: row.laterality as ExerciseCatalogItem['laterality'],
    impactLevel: row.impact_level as ExerciseCatalogItem['impactLevel'],
    primaryMuscles: row.exercise_muscles.filter((item) => item.role === 'primary').map((item) => muscleLabels[item.muscle_slug] ?? item.muscle_slug),
    secondaryMuscles: row.exercise_muscles.filter((item) => item.role === 'secondary').map((item) => muscleLabels[item.muscle_slug] ?? item.muscle_slug),
    requiredEquipment: row.exercise_equipment.filter((item) => item.requirement === 'required').map((item) => item.equipment?.slug ?? '').filter(Boolean),
    optionalEquipment: row.exercise_equipment.filter((item) => item.requirement === 'optional').map((item) => item.equipment?.slug ?? '').filter(Boolean),
    sourceName: source?.source_name ?? 'Unknown source', sourceAttribution: source?.attribution ?? null, sourceLicense: source?.license ?? null,
    media: row.exercise_media.map((item) => ({ uri: item.uri, kind: item.kind, altText: item.alt_text, attribution: item.attribution, license: item.license })),
  };
}

async function readCache(): Promise<ExerciseCatalogPage | null> {
  try { const raw = await AsyncStorage.getItem(CACHE_KEY); return raw ? JSON.parse(raw) as ExerciseCatalogPage : null; } catch { return null; }
}

export const exerciseCatalogService: ExerciseCatalogService = {
  async list({ offset, limit }): Promise<ServiceResult<ExerciseCatalogPage>> {
    const client = getSupabaseClient();
    if (!client) {
      const cache = await readCache();
      return cache ? { ok: true, value: { ...cache, items: cache.items.slice(offset, offset + limit), hasMore: offset + limit < cache.items.length }, source: 'local-preview', warning: 'Showing the last catalogue saved on this device.' }
        : { ok: false, error: { code: 'unavailable', message: 'Exercise catalogue is not configured. No sample exercises are being shown.', recoverable: true } };
    }

    const { data: versionRow, error: versionError } = await client.from('exercise_catalog_versions')
      .select('version').order('published_at', { ascending: false }).limit(1).maybeSingle();
    if (versionError || !versionRow) {
      const cache = await readCache();
      return cache ? { ok: true, value: { ...cache, items: cache.items.slice(offset, offset + limit), hasMore: offset + limit < cache.items.length }, source: 'local-preview', warning: 'Offline: showing the last catalogue saved on this device.' }
        : { ok: false, error: { code: versionError ? 'unavailable' : 'not-found', message: versionError ? 'Could not load the exercise catalogue. Check your connection and database access, then try again.' : 'No published exercise catalogue version is available.', recoverable: true, debugDetails: versionError ? `${versionError.code}: ${versionError.message}` : undefined } };
    }
    const end = offset + limit;
    const { data, error } = await client.from('exercises')
      .select('id,slug,name,category,exercise_type,summary,instructions,difficulty,movement_pattern,laterality,impact_level,exercise_muscles(role,muscle_slug),exercise_equipment(requirement,equipment:exercise_equipment_catalog(slug,name)),exercise_sources(source_name,attribution,license),exercise_media(uri,kind,alt_text,attribution,license)')
      .eq('publication_status', 'published').eq('catalog_version', versionRow.version).order('name').order('id').range(offset, end);
    if (error) {
      const cache = await readCache();
      return cache ? { ok: true, value: { ...cache, items: cache.items.slice(offset, end), hasMore: offset + limit < cache.items.length }, source: 'local-preview', warning: 'Offline: showing the last catalogue saved on this device.' }
        : { ok: false, error: { code: 'offline', message: 'Could not load the exercise catalogue. Check your connection and try again.', recoverable: true, debugDetails: error.message } };
    }
    const items = ((data ?? []) as unknown as Row[]).map(mapRow);
    const hasMore = items.length > limit;
    const page: ExerciseCatalogPage = { items: items.slice(0, limit), hasMore, catalogVersion: versionRow.version };
    try {
      const previous = offset === 0 ? [] : (await readCache())?.items ?? [];
      const combined = [...previous, ...page.items].filter((item, index, all) => all.findIndex((candidate) => candidate.id === item.id) === index);
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ ...page, items: combined, hasMore: false }));
    } catch { /* cache is optional */ }
    return { ok: true, value: page, source: 'remote' };
  },
};
