import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useEvent } from 'expo';
import { VideoView, useVideoPlayer } from 'expo-video';
import { benchlessColors, designTokens } from '../../design/tokens';
import { getDemonstrationState, type DemonstrationState, type ExerciseDemonstration as Demo } from './demonstrations';

export function ExerciseDemonstration({ exerciseId, darkMode }: { exerciseId: string; darkMode: boolean }) {
  const c = darkMode ? benchlessColors.dark : benchlessColors.light;
  const s = useMemo(() => StyleSheet.create({
    card: { padding: 13, gap: 9, borderRadius: designTokens.radius.card, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1 },
    title: { color: c.text, fontSize: designTokens.type.body, lineHeight: designTokens.lineHeight.body, fontWeight: '700' },
    body: { color: c.secondaryText, fontSize: designTokens.type.caption, lineHeight: designTokens.lineHeight.caption },
    error: { color: c.danger, fontSize: designTokens.type.caption, lineHeight: designTokens.lineHeight.caption },
    playerFrame: { height: 210, overflow: 'hidden', borderRadius: designTokens.radius.control, backgroundColor: '#000000', justifyContent: 'center' },
    video: { ...StyleSheet.absoluteFillObject }, thumbnail: { ...StyleSheet.absoluteFillObject, width: undefined, height: undefined },
    overlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.15)' },
    play: { minWidth: 52, minHeight: 52, borderRadius: 26, paddingHorizontal: 15, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
    playText: { color: c.onAccent, fontSize: 16, fontWeight: '800' },
    actions: { flexDirection: 'row', gap: 9, alignItems: 'center' },
    action: { minHeight: designTokens.control.minimum, paddingHorizontal: 12, borderRadius: designTokens.radius.control, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceRaised },
    actionText: { color: c.text, fontSize: designTokens.type.caption, fontWeight: '700' },
    accent: { color: c.accentStrong, fontSize: designTokens.type.caption, fontWeight: '700' },
    state: { minHeight: designTokens.control.minimum, flexDirection: 'row', alignItems: 'center', gap: 9 },
  }), [c]);
  const [state, setState] = useState<DemonstrationState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [started, setStarted] = useState(false);
  const [firstFrame, setFirstFrame] = useState(false);
  const viewRef = useRef<VideoView | null>(null);
  const player = useVideoPlayer(null, (value) => { value.loop = false; value.timeUpdateEventInterval = 1; });
  const statusEvent = useEvent(player, 'statusChange', { status: player.status });
  const playingEvent = useEvent(player, 'playingChange', { isPlaying: player.playing });

  const load = useCallback(async () => {
    setLoading(true); setError(''); setState(null); setStarted(false); setFirstFrame(false);
    const result = await getDemonstrationState(exerciseId);
    if (!result.ok) { setError(result.error.message); setLoading(false); return; }
    setState(result.value);
    if (result.value.demonstration) {
      try { await player.replaceAsync(result.value.demonstration.videoUrl); }
      catch { setError('The approved video could not be prepared for playback. Try again.'); }
    }
    setLoading(false);
  }, [exerciseId, player]);
  useEffect(() => { void load(); return () => { player.pause(); }; }, [load, player]);

  function playPause() {
    if (player.playing) player.pause();
    else { setStarted(true); player.play(); }
  }
  const demo: Demo | null = state?.demonstration ?? null;
  const status = statusEvent.status;
  const duration = demo?.durationSeconds ?? (Number.isFinite(player.duration) ? player.duration : 0);
  const durationLabel = duration > 0 ? `${Math.floor(duration / 60)}:${String(Math.floor(duration % 60)).padStart(2, '0')}` : '';

  if (loading) return <View style={s.card} accessibilityLiveRegion="polite"><Text style={s.title}>Exercise demonstration</Text><View style={s.state}><ActivityIndicator color={c.accentStrong}/><Text style={s.body}>Checking approved media…</Text></View></View>;
  if (error) return <View style={s.card}><Text style={s.title}>Exercise demonstration</Text><Text accessibilityRole="alert" style={s.error}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load()} style={s.action}><Text style={s.actionText}>Try again</Text></Pressable></View>;
  if (!demo) {
    const message = state?.availability === 'pending_review'
      ? 'A demonstration has been submitted and is pending review. It will appear here only after approval.'
      : 'No approved demonstration is available for this exercise yet.';
    return <View style={s.card}><Text style={s.title}>Exercise demonstration</Text><Text style={s.body}>{message}</Text></View>;
  }
  return <View style={s.card}>
    <View><Text style={s.title}>{demo.title}</Text><Text style={s.body}>{durationLabel ? `${durationLabel} · ` : ''}Approved exercise demonstration</Text></View>
    <View style={s.playerFrame}>
      <VideoView ref={viewRef} player={player} style={s.video} contentFit="contain" nativeControls fullscreenOptions={{ enable: true }} onFirstFrameRender={() => setFirstFrame(true)}/>
      {(!started || !firstFrame) && demo.thumbnailUrl ? <Image source={{ uri: demo.thumbnailUrl }} style={s.thumbnail} contentFit="contain" accessibilityLabel={`${demo.title} video thumbnail`}/> : null}
      {status === 'loading' ? <View style={s.overlay}><ActivityIndicator color="#FFFFFF" size="large"/><Text style={s.body}>Loading video…</Text></View> : null}
      {!started && status !== 'error' ? <View style={s.overlay}><Pressable accessibilityRole="button" accessibilityLabel={`Play ${demo.title}`} onPress={playPause} style={s.play}><Text style={s.playText}>Play</Text></Pressable></View> : null}
      {status === 'error' ? <View style={s.overlay}><Text accessibilityRole="alert" style={s.error}>Video playback failed. The link may have expired or the connection may have dropped.</Text><Pressable accessibilityRole="button" onPress={() => void load()} style={s.action}><Text style={s.actionText}>Get a fresh link and retry</Text></Pressable></View> : null}
    </View>
    <View style={s.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel={playingEvent.isPlaying ? 'Pause demonstration' : 'Play demonstration'} onPress={playPause} style={s.action}><Text style={s.actionText}>{playingEvent.isPlaying ? 'Pause' : 'Play'}</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Play demonstration full screen" onPress={() => { void viewRef.current?.enterFullscreen().catch(() => setError('Full-screen playback could not start. Try again.')); }} style={s.action}><Text style={s.actionText}>Full screen</Text></Pressable>
      {durationLabel ? <Text style={s.accent}>{durationLabel}</Text> : null}
    </View>
    <Text style={s.body}>{demo.rightsHolder} · {demo.licenseName}</Text>
  </View>;
}
