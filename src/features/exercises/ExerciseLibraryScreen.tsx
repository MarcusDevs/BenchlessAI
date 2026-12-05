import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { benchlessColors, designTokens } from '../../design/tokens';
import { GlassSurface } from '../../design/GlassSurface';
import { exerciseCatalogService } from './catalogService';
import { ExerciseThumbnail } from './ExerciseThumbnail';
import { ExerciseDemonstration } from './ExerciseDemonstration';
import { ExerciseMediaSubmissionScreen } from './ExerciseMediaSubmissionScreen';
import { canManageExerciseMedia } from './demonstrations';
import type { ExerciseCatalogItem, ExerciseLibraryFilters } from './types';

const PAGE_SIZE = 100;
const categories = ['All', 'Upper body', 'Lower body', 'Core', 'Cardio & conditioning', 'Mobility', 'Full body'] as const;
const muscles = ['Chest', 'Upper back', 'Lats', 'Shoulders', 'Biceps', 'Triceps', 'Forearms', 'Quadriceps', 'Hamstrings', 'Glutes', 'Calves', 'Abdominals', 'Obliques', 'Lower back', 'Hip flexors'] as const;
const equipmentOptions = ['No equipment', 'Barbell', 'Dumbbells', 'Bench', 'Cable machine', 'Machine', 'Resistance band', 'Kettlebell', 'Pull-up bar', 'Step or box', 'Exercise mat', 'Stationary bike', 'Treadmill', 'Jump rope'] as const;
const equipmentAliases: Record<string, string[]> = {
  'No equipment': ['none'], Barbell: ['barbell'], Dumbbells: ['dumbbells'], Bench: ['bench'],
  'Cable machine': ['cable-machine'], Machine: ['lat-pulldown-machine','row-machine','chest-press-machine','leg-press-machine','leg-curl-machine','leg-extension-machine','smith-machine','reverse-fly-machine'],
  'Resistance band': ['resistance-band'], Kettlebell: ['kettlebell'], 'Pull-up bar': ['pull-up-bar'],
  'Step or box': ['step-or-box'], 'Exercise mat': ['exercise-mat'], 'Stationary bike': ['stationary-bike'], Treadmill: ['treadmill'], 'Jump rope': ['jump-rope'],
};
const equipmentNames: Record<string, string> = { none: 'No equipment', barbell: 'Barbell', dumbbells: 'Dumbbells', bench: 'Bench', 'cable-machine': 'Cable machine', 'lat-pulldown-machine': 'Lat pulldown machine', 'row-machine': 'Seated row machine', 'chest-press-machine': 'Chest press machine', 'leg-press-machine': 'Leg press machine', 'leg-curl-machine': 'Leg curl machine', 'leg-extension-machine': 'Leg extension machine', 'smith-machine': 'Smith machine', 'reverse-fly-machine': 'Reverse fly machine', 'resistance-band': 'Resistance band', kettlebell: 'Kettlebell', 'pull-up-bar': 'Pull-up bar', 'step-or-box': 'Step or box', 'exercise-mat': 'Exercise mat', 'stationary-bike': 'Stationary bike', treadmill: 'Treadmill', 'jump-rope': 'Jump rope' };
const dark = benchlessColors.dark;
const light = benchlessColors.light;
type Palette = { background: string; surface: string; surfaceRaised: string; surfaceSelected: string; accent: string; accentStrong: string; onAccent: string; text: string; secondaryText: string; tertiaryText: string; border: string };

function categoryName(value: string): string {
  return ({ 'upper-body': 'Upper body', 'lower-body': 'Lower body', core: 'Core', 'cardio-conditioning': 'Cardio & conditioning', mobility: 'Mobility', 'full-body': 'Full body' } as Record<string, string>)[value] ?? value;
}
function title(value: string): string { return value ? value[0].toUpperCase() + value.slice(1) : value; }

export function ExerciseLibraryScreen({ darkMode, userEquipment, active, filters, onFiltersChange, liquidGlassEnabled, reduceTransparency }: { darkMode: boolean; userEquipment: string[]; active: boolean; filters: ExerciseLibraryFilters; onFiltersChange: (next: ExerciseLibraryFilters | ((current: ExerciseLibraryFilters) => ExerciseLibraryFilters)) => void; liquidGlassEnabled: boolean; reduceTransparency: boolean }) {
  const c = darkMode ? dark : light;
  const s = useMemo(() => styles(c), [c]);
  const [items, setItems] = useState<ExerciseCatalogItem[]>([]);
  const [selected, setSelected] = useState<ExerciseCatalogItem | null>(null);
  const { query, category, selectedMuscles, selectedEquipment, onlyMyEquipment, filtersExpanded } = filters;
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [version, setVersion] = useState('');
  const [warning, setWarning] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [contentEditor, setContentEditor] = useState(false);
  const [mediaSubmissionOpen, setMediaSubmissionOpen] = useState(false);

  const load = useCallback(async (first = false) => {
    if (first) { setLoading(true); setError(''); setWarning(''); }
    else setLoadingMore(true);
    const nextOffset = first ? 0 : offset;
    const result = await exerciseCatalogService.list({ offset: nextOffset, limit: PAGE_SIZE });
    if (!result.ok) { setError(result.error.message); }
    else {
      setItems((current) => first ? result.value.items : [...current, ...result.value.items]);
      setOffset(nextOffset + result.value.items.length);
      setHasMore(result.value.hasMore);
      setVersion(result.value.catalogVersion);
      setWarning(result.warning ?? '');
      setError('');
    }
    setLoading(false); setLoadingMore(false);
  }, [offset]);
  useEffect(() => { if (active && items.length === 0 && !error) void load(true); }, [active, error, items.length, load]);
  useEffect(() => { let mounted = true; if (active) void canManageExerciseMedia().then((value) => { if (mounted) setContentEditor(value); }); return () => { mounted = false; }; }, [active]);

  const mappedEquipment = useMemo(() => {
    if (userEquipment.includes('Full gym')) return new Set(Object.values(equipmentAliases).flat());
    const allowed = new Set<string>(['none']);
    if (userEquipment.includes('Dumbbells at home')) allowed.add('dumbbells');
    return allowed;
  }, [userEquipment]);
  const filtered = useMemo(() => items.filter((item) => {
    const equipmentText = [...item.requiredEquipment, ...item.optionalEquipment].map((value) => equipmentNames[value] ?? value).join(' ');
    const text = `${item.name} ${item.summary ?? ''} ${item.primaryMuscles.join(' ')} ${item.secondaryMuscles.join(' ')} ${equipmentText}`.toLocaleLowerCase();
    const categoryMatch = category === 'All' || categoryName(item.category) === category;
    const muscleNames = [...item.primaryMuscles, ...item.secondaryMuscles].map((v) => v.toLocaleLowerCase());
    const muscleMatch = selectedMuscles.length === 0 || selectedMuscles.every((muscle) => muscleNames.includes(muscle.toLocaleLowerCase()));
    const equipmentSlugs = [...item.requiredEquipment, ...item.optionalEquipment].map((value) => value.toLocaleLowerCase());
    const equipmentMatch = selectedEquipment.length === 0 || selectedEquipment.every((equipment) => equipmentAliases[equipment].some((slug) => equipmentSlugs.includes(slug)));
    const myEquipmentMatch = !onlyMyEquipment || item.requiredEquipment.every((equipment) => mappedEquipment.has(equipment.toLocaleLowerCase()));
    return categoryMatch && muscleMatch && equipmentMatch && myEquipmentMatch && text.includes(query.trim().toLocaleLowerCase());
  }), [items, category, selectedMuscles, selectedEquipment, onlyMyEquipment, mappedEquipment, query]);
  function updateFilters(update: Partial<ExerciseLibraryFilters>) { onFiltersChange((current) => ({ ...current, ...update })); }
  function toggle(values: string[], value: string): string[] { return values.includes(value) ? values.filter((item) => item !== value) : [...values, value]; }
  function resetFilters() { updateFilters({ query: '', category: 'All', selectedMuscles: [], selectedEquipment: [], onlyMyEquipment: false }); }

  if (selected && mediaSubmissionOpen) return <ExerciseMediaSubmissionScreen exerciseId={selected.id} exerciseName={selected.name} darkMode={darkMode} onClose={() => setMediaSubmissionOpen(false)} onSubmitted={() => setMediaSubmissionOpen(false)}/>;

  if (selected) return <ScrollView contentContainerStyle={s.page} showsVerticalScrollIndicator={false}>
    <Pressable accessibilityRole="button" accessibilityLabel="Back to exercise library" onPress={() => setSelected(null)} style={s.back}><Text style={s.backText}>‹</Text><Text style={s.backLabel}>Library</Text></Pressable>
    <Text style={s.eyebrow}>{categoryName(selected.category).toUpperCase()} · {title(selected.type)}</Text>
    <Text style={s.title}>{selected.name}</Text>
    {selected.summary ? <Text style={s.subtitle}>{selected.summary}</Text> : null}
    <View style={s.notice}><Text style={s.noticeTitle}>Catalogue details</Text><Text style={s.noticeBody}>This information describes the movement. It does not decide whether it is suitable for an injury or add it to your plan.</Text></View>
    <Text style={s.section}>MUSCLES</Text>
    <View style={s.card}><Text style={s.rowTitle}>Primary</Text><Text style={s.body}>{selected.primaryMuscles.length ? selected.primaryMuscles.join(' · ') : 'Not specified'}</Text>{selected.secondaryMuscles.length ? <><Text style={[s.rowTitle, s.spaceTop]}>Also involved</Text><Text style={s.body}>{selected.secondaryMuscles.join(' · ')}</Text></> : null}</View>
    <Text style={s.section}>EQUIPMENT</Text>
    <View style={s.card}><Text style={s.body}>Required: {selected.requiredEquipment.length ? selected.requiredEquipment.map((value) => equipmentNames[value] ?? value).join(' · ') : 'Not specified'}</Text>{selected.optionalEquipment.length ? <Text style={[s.body, s.spaceTop]}>Optional: {selected.optionalEquipment.map((value) => equipmentNames[value] ?? value).join(' · ')}</Text> : null}</View>
    <Text style={s.section}>MOVEMENT DETAILS · NOT A SAFETY RATING</Text>
    <View style={s.card}><Text style={s.body}>{[selected.difficulty, selected.movementPattern?.replace(/-/g, ' '), selected.laterality, selected.impactLevel ? `${selected.impactLevel} impact` : null].filter(Boolean).map((value) => title(String(value))).join(' · ') || 'No movement descriptors provided.'}</Text></View>
    <Text style={s.section}>HOW TO DO IT</Text>
    {selected.instructions.map((step, index) => <View key={`${selected.id}-${index}`} style={s.step}><Text style={s.stepNumber}>{index + 1}</Text><Text style={s.body}>{step}</Text></View>)}
    <Text style={s.section}>DEMONSTRATION</Text>
    <ExerciseDemonstration exerciseId={selected.id} darkMode={darkMode}/>
    {contentEditor ? <Pressable accessibilityRole="button" onPress={() => setMediaSubmissionOpen(true)} style={s.action}><Text style={s.actionText}>Manage demonstrations</Text></Pressable> : null}
    <View style={s.metaCard}><Text style={s.metaLabel}>CONTENT SOURCE</Text><Text style={s.body}>{selected.sourceName}{selected.sourceAttribution ? ` · ${selected.sourceAttribution}` : ''}</Text><Text style={s.metaFoot}>{selected.sourceLicense ?? 'No separate licence listed'}</Text></View>
    <Text style={s.metaFoot}>Version {version || 'catalogue'}. Exercise descriptions do not establish demonstration rights.</Text>
  </ScrollView>;

  const selectedFilterCount = selectedMuscles.length + selectedEquipment.length + Number(onlyMyEquipment);
  const hasFilters = category !== 'All' || selectedFilterCount > 0;
  return <View style={s.libraryRoot}>
    <ScrollView style={s.libraryScroll} contentContainerStyle={[s.page, s.libraryContent]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
    <Text style={s.section}>CATEGORY</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.horizontalChips}>{categories.map((value) => <Chip key={value} label={value} selected={category === value} onPress={() => updateFilters({ category: value })} s={s}/>)}</ScrollView>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: filtersExpanded }} onPress={() => updateFilters({ filtersExpanded: !filtersExpanded })} style={s.filterToggle}><Text style={s.rowTitle}>Muscle and equipment filters</Text><Text style={s.accentText}>{selectedFilterCount ? `${selectedFilterCount} selected` : filtersExpanded ? 'Hide' : 'Show'}</Text></Pressable>
    {filtersExpanded ? <>
      <Text style={s.section}>MUSCLE GROUP</Text><View style={s.chips}>{muscles.map((value) => <Chip key={value} label={value} selected={selectedMuscles.includes(value)} onPress={() => updateFilters({ selectedMuscles: toggle(selectedMuscles, value) })} s={s}/>)}</View>
      <Text style={s.section}>EQUIPMENT</Text><View style={s.chips}>{equipmentOptions.map((value) => <Chip key={value} label={value} selected={selectedEquipment.includes(value)} onPress={() => updateFilters({ selectedEquipment: toggle(selectedEquipment, value) })} s={s}/>)}</View>
      <Pressable accessibilityRole="switch" accessibilityState={{ checked: onlyMyEquipment }} onPress={() => updateFilters({ onlyMyEquipment: !onlyMyEquipment })} style={[s.myEquipment, onlyMyEquipment && s.selectedCard]}><View style={s.flex}><Text style={s.rowTitle}>Only my equipment</Text><Text style={s.small}>{userEquipment.length ? userEquipment.join(' · ') : 'No equipment saved in setup'}</Text></View><View style={[s.switch, onlyMyEquipment && s.switchOn]}><View style={[s.knob, onlyMyEquipment && s.knobOn]}/></View></Pressable>
    </> : null}
    {hasFilters || query ? <Pressable accessibilityRole="button" onPress={resetFilters} style={s.reset}><Text style={s.accentText}>Reset search and filters</Text></Pressable> : null}
    {warning ? <View style={s.warning}><Text style={s.warningText}>{warning} Some entries may not be available offline.</Text></View> : null}
    <View style={s.notice}><Text style={s.noticeTitle}>Exercise information is not an injury check</Text><Text style={s.noticeBody}>Use movements approved in your current plan. This library does not label exercises as safe or unlock restricted movements.</Text></View>
    <Text style={s.metaFoot}>Photos are illustrative until licensed exercise demonstrations are available.</Text>
    <View style={s.resultHeading}><Text style={s.section}>EXERCISES</Text><Text style={s.small}>{filtered.length}{hasMore ? '+' : ''} results</Text></View>
    {loading ? <View style={s.state}><ActivityIndicator color={c.accentStrong}/><Text style={s.body}>Loading exercise catalogue…</Text></View> : error ? <View style={s.state}><Text style={s.rowTitle}>Couldn’t load exercises</Text><Text style={s.body}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load(true)} style={s.action}><Text style={s.actionText}>Try again</Text></Pressable></View> : filtered.length ? <View style={s.list}>{filtered.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${item.name}. ${categoryName(item.category)}. ${item.primaryMuscles.join(', ') || 'Muscles not specified'}.`} onPress={() => setSelected(item)} style={s.exercise}><ExerciseThumbnail item={item} size={54} darkMode={darkMode}/><View style={s.flex}><Text style={s.rowTitle}>{item.name}</Text><Text style={s.small}>{categoryName(item.category)} · {item.primaryMuscles.join(', ') || 'Muscles not specified'}</Text><Text style={s.small}>{item.requiredEquipment.length ? item.requiredEquipment.join(', ') : 'No required equipment'}</Text></View><Text style={s.chevron}>›</Text></Pressable>)}</View> : <View style={s.state}><Text style={s.rowTitle}>{items.length ? 'No matching exercises' : 'No published exercises yet'}</Text><Text style={s.body}>{items.length ? 'Try another search or reset your filters.' : 'The catalogue is empty or unavailable. No sample records are being substituted.'}</Text>{items.length ? <Pressable accessibilityRole="button" onPress={resetFilters} style={s.action}><Text style={s.actionText}>Reset filters</Text></Pressable> : null}</View>}
    {!loading && !error && hasMore ? <Pressable accessibilityRole="button" disabled={loadingMore} onPress={() => void load(false)} style={s.more}>{loadingMore ? <ActivityIndicator color={c.accentStrong}/> : <Text style={s.accentText}>Load more exercises</Text>}</Pressable> : null}
    <Text style={s.metaFoot}>Catalogue {version || 'v1'} · Source and media rights are recorded separately.</Text>
    </ScrollView>
    <GlassSurface darkMode={darkMode} liquidGlassEnabled={liquidGlassEnabled} reduceTransparency={reduceTransparency} style={s.libraryToolbar}>
      <Text style={s.toolbarTitle}>Library</Text>
      <View style={s.searchBox}><Text style={s.searchIcon}>⌕</Text><TextInput value={query} onChangeText={(value) => updateFilters({ query: value })} placeholder="Search exercises" placeholderTextColor={c.tertiaryText} accessibilityLabel="Search exercise name, muscle, or equipment" returnKeyType="search" style={s.search}/>{query ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => updateFilters({ query: '' })} style={s.clear}><Text style={s.clearText}>×</Text></Pressable> : null}</View>
    </GlassSurface>
  </View>;
}

function Chip({ label, selected, onPress, s }: { label: string; selected: boolean; onPress: () => void; s: ReturnType<typeof styles> }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[s.chip, selected && s.chipSelected]}><Text style={[s.chipText, selected && s.chipTextSelected]}>{label}</Text></Pressable>;
}

function styles(c: Palette) {
  return StyleSheet.create({
    page: { paddingHorizontal: designTokens.spacing.md, paddingTop: designTokens.spacing.md, paddingBottom: designTokens.control.tabBar + designTokens.spacing.xl, gap: 10 },
    libraryRoot: { flex: 1 }, libraryScroll: { flex: 1 }, libraryContent: { paddingTop: 132 },
    libraryToolbar: { position: 'absolute', top: 0, left: designTokens.spacing.md, right: designTokens.spacing.md, zIndex: 10, paddingHorizontal: 13, paddingTop: 9, paddingBottom: 11, gap: 7, borderRadius: designTokens.radius.card },
    toolbarTitle: { color: c.text, fontSize: designTokens.type.title, lineHeight: designTokens.lineHeight.title, fontWeight: '700' },
    title: { color: c.text, fontSize: designTokens.type.title, lineHeight: designTokens.lineHeight.title, fontWeight: '700' },
    subtitle: { color: c.secondaryText, fontSize: designTokens.type.bodyCompact, lineHeight: designTokens.lineHeight.bodyCompact, marginBottom: 4 },
    section: { color: c.secondaryText, fontSize: designTokens.type.caption, lineHeight: designTokens.lineHeight.caption, fontWeight: '800', letterSpacing: 0.7, marginTop: 10 },
    searchBox: { minHeight: 52, borderRadius: designTokens.radius.control, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 10 },
    searchIcon: { color: c.accentStrong, fontSize: 24 }, search: { color: c.text, fontSize: designTokens.type.bodyCompact, flex: 1, paddingVertical: 10 },
    clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, clearText: { color: c.secondaryText, fontSize: 24 },
    horizontalChips: { flexDirection: 'row', gap: 7 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { minHeight: designTokens.control.minimum, borderRadius: designTokens.radius.pill, paddingHorizontal: 13, justifyContent: 'center', borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }, chipSelected: { borderColor: c.accentStrong, backgroundColor: c.surfaceSelected }, chipText: { color: c.secondaryText, fontSize: designTokens.type.footnote }, chipTextSelected: { color: c.text, fontWeight: '700' },
    filterToggle: { minHeight: designTokens.control.minimum, paddingHorizontal: 13, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: c.border, borderRadius: designTokens.radius.control, backgroundColor: c.surface },
    myEquipment: { minHeight: 66, paddingHorizontal: 13, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: designTokens.radius.card }, selectedCard: { borderColor: c.accentStrong, backgroundColor: c.surfaceSelected }, flex: { flex: 1, gap: 3 }, rowTitle: { color: c.text, fontSize: designTokens.type.bodyCompact, lineHeight: designTokens.lineHeight.bodyCompact, fontWeight: '700' }, small: { color: c.secondaryText, fontSize: designTokens.type.caption, lineHeight: designTokens.lineHeight.caption }, switch: { width: 48, height: 30, borderRadius: 15, padding: 4, justifyContent: 'center', backgroundColor: c.border }, switchOn: { backgroundColor: c.accentStrong }, knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: c.text }, knobOn: { alignSelf: 'flex-end', backgroundColor: c.onAccent },
    reset: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }, accentText: { color: c.accentStrong, fontSize: designTokens.type.footnote, fontWeight: '700' },
    notice: { padding: 13, gap: 4, borderRadius: designTokens.radius.control, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }, noticeTitle: { color: c.text, fontSize: designTokens.type.footnote, fontWeight: '700' }, noticeBody: { color: c.secondaryText, fontSize: designTokens.type.caption, lineHeight: 18 }, warning: { borderRadius: 12, backgroundColor: c.surfaceSelected, padding: 11 }, warningText: { color: c.text, fontSize: designTokens.type.caption, lineHeight: 17 },
    resultHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 3 }, list: { gap: 8 }, exercise: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 10, borderRadius: designTokens.radius.control, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }, exerciseIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceRaised }, iconText: { color: c.accentStrong, fontSize: 23, fontWeight: '700' }, chevron: { color: c.tertiaryText, fontSize: 24, paddingHorizontal: 2 },
    state: { alignItems: 'center', gap: 9, paddingVertical: 26, paddingHorizontal: 18, borderRadius: designTokens.radius.card, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }, body: { color: c.secondaryText, fontSize: designTokens.type.bodyCompact, lineHeight: designTokens.lineHeight.bodyCompact }, action: { minHeight: 46, paddingHorizontal: 20, borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: c.accent }, actionText: { color: c.onAccent, fontSize: designTokens.type.footnote, fontWeight: '800' }, more: { minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    back: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9 }, backText: { color: c.text, fontSize: 28 }, backLabel: { color: c.accentStrong, fontSize: designTokens.type.bodyCompact, fontWeight: '700' }, eyebrow: { color: c.accentStrong, fontSize: designTokens.type.caption, fontWeight: '800', letterSpacing: 0.6 }, card: { padding: 14, gap: 5, borderRadius: designTokens.radius.control, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }, spaceTop: { marginTop: 10 }, step: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, padding: 13, borderRadius: designTokens.radius.control, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }, stepNumber: { color: c.accentStrong, fontSize: designTokens.type.bodyCompact, fontWeight: '800' }, metaCard: { padding: 14, borderRadius: designTokens.radius.control, backgroundColor: c.surface }, metaLabel: { color: c.secondaryText, fontSize: designTokens.type.caption, fontWeight: '800', marginBottom: 6 }, metaFoot: { color: c.tertiaryText, fontSize: designTokens.type.caption, lineHeight: 17, marginTop: 4 },
  });
}
