import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { benchlessColors, designTokens } from '../../design/tokens';
import { canManageExerciseMedia, submitExerciseDemonstration, type PickedMediaFile } from './demonstrations';

type MediaSource = 'benchless_original' | 'licensed' | 'permitted_third_party';
export function ExerciseMediaSubmissionScreen({ exerciseId, exerciseName, darkMode, onClose, onSubmitted }: { exerciseId: string; exerciseName: string; darkMode: boolean; onClose: () => void; onSubmitted: () => void }) {
  const c = darkMode ? benchlessColors.dark : benchlessColors.light;
  const s = useMemo(() => StyleSheet.create({ root: { flex: 1, backgroundColor: c.background }, page: { padding: designTokens.spacing.md, paddingBottom: designTokens.spacing.xl, gap: 12 }, title: { color: c.text, fontSize: designTokens.type.title, lineHeight: designTokens.lineHeight.title, fontWeight: '700' }, body: { color: c.secondaryText, fontSize: designTokens.type.caption, lineHeight: designTokens.lineHeight.caption }, label: { color: c.secondaryText, fontSize: designTokens.type.caption, fontWeight: '800', letterSpacing: 0.5 }, field: { minHeight: 48, paddingHorizontal: 12, borderRadius: designTokens.radius.control, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, color: c.text, fontSize: designTokens.type.bodyCompact }, card: { padding: 13, gap: 8, borderRadius: designTokens.radius.card, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }, pick: { minHeight: 52, borderRadius: designTokens.radius.control, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }, button: { minHeight: designTokens.control.minimum, borderRadius: designTokens.radius.control, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent }, buttonText: { color: c.onAccent, fontSize: designTokens.type.caption, fontWeight: '800' }, secondary: { backgroundColor: c.surfaceRaised }, secondaryText: { color: c.text }, chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { minHeight: 44, paddingHorizontal: 11, justifyContent: 'center', borderRadius: designTokens.radius.pill, backgroundColor: c.surfaceRaised, borderWidth: 1, borderColor: c.border }, chipOn: { borderColor: c.accentStrong, backgroundColor: c.surfaceSelected }, chipText: { color: c.text, fontSize: designTokens.type.caption }, danger: { color: c.danger, fontSize: designTokens.type.caption }, accent: { color: c.accentStrong, fontSize: designTokens.type.caption, fontWeight: '700' }, row: { flexDirection: 'row', gap: 8 }, flex: { flex: 1 } }), [c]);
  const [authorised, setAuthorised] = useState<boolean | null>(null);
  const [video, setVideo] = useState<PickedMediaFile | null>(null);
  const [thumbnail, setThumbnail] = useState<PickedMediaFile | null>(null);
  const [title, setTitle] = useState(`${exerciseName} demonstration`);
  const [duration, setDuration] = useState('');
  const [source, setSource] = useState<MediaSource>('benchless_original');
  const [rightsHolder, setRightsHolder] = useState('');
  const [licenseName, setLicenseName] = useState('');
  const [licenseUrl, setLicenseUrl] = useState('');
  const [permissionReference, setPermissionReference] = useState('');
  const [isPrimary, setIsPrimary] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => { let mounted = true; void canManageExerciseMedia().then((value) => { if (mounted) setAuthorised(value); }); return () => { mounted = false; }; }, []);

  async function pickVideo() {
    let result: DocumentPicker.DocumentPickerResult;
    try { result = await DocumentPicker.getDocumentAsync({ type: ['video/mp4', 'video/quicktime'], copyToCacheDirectory: true }); }
    catch { setMessage('Could not open the video picker. Check file access and try again.'); return; }
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    if (asset.size && asset.size > 100 * 1024 * 1024) { setMessage('Choose a video smaller than 100 MB.'); return; }
    if (asset.mimeType !== 'video/mp4' && asset.mimeType !== 'video/quicktime') { setMessage('Choose an MP4 or QuickTime video.'); return; }
    setVideo({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType, size: asset.size }); setMessage('');
  }
  async function pickThumbnail() {
    let result: DocumentPicker.DocumentPickerResult;
    try { result = await DocumentPicker.getDocumentAsync({ type: ['image/jpeg', 'image/png', 'image/webp'], copyToCacheDirectory: true }); }
    catch { setMessage('Could not open the image picker. Check file access and try again.'); return; }
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    if (asset.size && asset.size > 10 * 1024 * 1024) { setMessage('Choose a thumbnail smaller than 10 MB.'); return; }
    setThumbnail({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType, size: asset.size }); setMessage('');
  }
  async function submit() {
    if (!video || !thumbnail) { setMessage('Select a video and thumbnail first.'); return; }
    const durationSeconds = Number(duration);
    if (!Number.isInteger(durationSeconds) || durationSeconds < 1 || durationSeconds > 3600) { setMessage('Enter the video length in seconds, from 1 to 3,600.'); return; }
    setBusy(true); setMessage('Uploading to private Supabase Storage…');
    let result: Awaited<ReturnType<typeof submitExerciseDemonstration>>;
    try { result = await submitExerciseDemonstration({ exerciseId, title, durationSeconds, source, rightsHolder, licenseName, licenseUrl, permissionReference, isPrimary, video, thumbnail }); }
    catch { setBusy(false); setMessage('Upload could not finish. Check your connection and retry.'); return; }
    setBusy(false);
    if (!result.ok) { setMessage(result.error.message); return; }
    setMessage('Uploaded and submitted for review. The video will not appear to trainees until a reviewer approves it.');
    onSubmitted();
  }

  if (authorised === null) return <View style={[s.root, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator color={c.accentStrong}/><Text style={s.body}>Checking content access…</Text></View>;
  if (!authorised) return <View style={s.root}><ScrollView contentContainerStyle={s.page}><Pressable onPress={onClose} accessibilityRole="button" style={s.button}><Text style={s.buttonText}>Back</Text></Pressable><Text style={s.title}>Content access required</Text><Text style={s.body}>Only a Benchless content editor or reviewer may upload exercise media. Access is granted in Supabase app metadata; no service-role key is used by this app.</Text></ScrollView></View>;
  return <View style={s.root}><ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
    <Pressable onPress={onClose} accessibilityRole="button" style={[s.button, s.secondary]}><Text style={[s.buttonText, s.secondaryText]}>‹  Exercise details</Text></Pressable>
    <Text style={s.title}>Submit a demonstration</Text><Text style={s.body}>For {exerciseName}. Uploads stay private while awaiting review.</Text>
    <View style={s.card}><Text style={s.label}>VIDEO · MP4 OR MOV · UP TO 100 MB</Text><Pressable accessibilityRole="button" onPress={() => void pickVideo()} style={s.pick}><Text style={s.body}>{video?.name ?? 'Choose video'}</Text><Text style={s.accent}>Browse</Text></Pressable><Text style={s.label}>THUMBNAIL · JPG, PNG OR WEBP · UP TO 10 MB</Text><Pressable accessibilityRole="button" onPress={() => void pickThumbnail()} style={s.pick}><Text style={s.body}>{thumbnail?.name ?? 'Choose thumbnail'}</Text><Text style={s.accent}>Browse</Text></Pressable><Text style={s.body}>Enter duration in seconds; upload size and type are checked again by Storage policy.</Text></View>
    <Text style={s.label}>DEMONSTRATION TITLE</Text><TextInput value={title} onChangeText={setTitle} style={s.field} accessibilityLabel="Demonstration title"/>
    <Text style={s.label}>DURATION IN SECONDS</Text><TextInput value={duration} onChangeText={(value) => setDuration(value.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" style={s.field} accessibilityLabel="Video duration in seconds"/>
    <Text style={s.label}>MEDIA SOURCE</Text><View style={s.chipRow}>{([{ key: 'benchless_original', label: 'Benchless original' }, { key: 'licensed', label: 'Licensed' }, { key: 'permitted_third_party', label: 'Permission granted' }] as const).map((item) => <Pressable key={item.key} accessibilityRole="radio" accessibilityState={{ selected: source === item.key }} onPress={() => setSource(item.key)} style={[s.chip, source === item.key && s.chipOn]}><Text style={s.chipText}>{item.label}</Text></Pressable>)}</View>
    <Text style={s.label}>RIGHTS HOLDER / OWNER</Text><TextInput value={rightsHolder} onChangeText={setRightsHolder} style={s.field} accessibilityLabel="Rights holder or owner"/>
    <Text style={s.label}>LICENCE OR RIGHTS BASIS</Text><TextInput value={licenseName} onChangeText={setLicenseName} style={s.field} accessibilityLabel="Licence name or rights basis" placeholder="Example: Benchless original work" placeholderTextColor={c.tertiaryText}/>
    <Text style={s.label}>LICENCE URL · OPTIONAL</Text><TextInput value={licenseUrl} onChangeText={setLicenseUrl} autoCapitalize="none" keyboardType="url" style={s.field} accessibilityLabel="Licence URL"/>
    <Text style={s.label}>PERMISSION / RIGHTS EVIDENCE REFERENCE</Text><TextInput value={permissionReference} onChangeText={setPermissionReference} style={s.field} accessibilityLabel="Permission or rights evidence reference" placeholder="Internal document or release reference" placeholderTextColor={c.tertiaryText}/>
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: isPrimary }} onPress={() => setIsPrimary((value) => !value)} style={[s.pick, { justifyContent: 'flex-start', gap: 10 }]}><Text style={s.accent}>{isPrimary ? '✓' : '○'}</Text><Text style={s.body}>Request this as the primary demonstration</Text></Pressable>
    <Text style={s.body}>A reviewer will confirm the primary designation. If another approved primary exists, the reviewer must replace it during approval.</Text>
    <View style={s.card}><Text style={s.body}>Submission is not approval. A content reviewer must verify the exercise match, ownership and usage rights before the app can play this video.</Text></View>
    {message ? <Text accessibilityRole={message.startsWith('Uploaded') ? undefined : 'alert'} style={message.startsWith('Uploaded') ? s.accent : s.danger}>{message}</Text> : null}
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => void submit()} style={[s.button, busy && { opacity: 0.55 }]}><Text style={s.buttonText}>{busy ? 'Uploading…' : 'Upload and submit for review'}</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={onClose} style={[s.button, s.secondary]}><Text style={[s.buttonText, s.secondaryText]}>Cancel</Text></Pressable>
  </ScrollView></View>;
}
