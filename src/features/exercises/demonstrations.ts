import type { ServiceResult } from '../../services/contracts';
import { File } from 'expo-file-system';
import { getSupabaseClient } from '../auth/supabaseClient';

export type DemonstrationAvailability = 'none' | 'pending_review' | 'approved';
export type ExerciseDemonstration = {
  id: string;
  exerciseId: string;
  title: string;
  videoUrl: string;
  thumbnailUrl: string;
  durationSeconds: number;
  isPrimary: boolean;
  source: 'benchless_original' | 'licensed' | 'permitted_third_party';
  rightsHolder: string;
  licenseName: string;
};
export type DemonstrationState = { availability: DemonstrationAvailability; demonstration: ExerciseDemonstration | null };

export async function getDemonstrationState(exerciseId: string): Promise<ServiceResult<DemonstrationState>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: { code: 'unavailable', message: 'Exercise demonstration service is not configured.', recoverable: true } };
  const { data: state, error: stateError } = await client.from('exercise_demo_availability').select('availability').eq('exercise_id', exerciseId).maybeSingle();
  if (stateError) return { ok: false, error: { code: 'offline', message: 'Could not check demonstration availability.', recoverable: true, debugDetails: stateError.message } };
  const availability = (state?.availability ?? 'none') as DemonstrationAvailability;
  if (availability !== 'approved') return { ok: true, value: { availability, demonstration: null }, source: 'remote' };

  const { data, error } = await client.from('exercise_demonstrations').select('id,exercise_id,title,video_object_path,thumbnail_object_path,duration_seconds,is_primary,media_source,rights_holder,license_name').eq('exercise_id', exerciseId).eq('review_status', 'approved').contains('allowed_use', ['mobile_app']).order('is_primary', { ascending: false }).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error || !data) return { ok: false, error: { code: 'offline', message: 'An approved demonstration could not be loaded. Try again.', recoverable: true, debugDetails: error?.message } };
  const [video, thumbnail] = await Promise.all([
    client.storage.from('exercise-demo-videos').createSignedUrl(data.video_object_path, 5 * 60),
    client.storage.from('exercise-demo-thumbnails').createSignedUrl(data.thumbnail_object_path, 5 * 60),
  ]);
  if (video.error || thumbnail.error || !video.data?.signedUrl || !thumbnail.data?.signedUrl) {
    return { ok: false, error: { code: 'unavailable', message: 'The approved video or thumbnail is unavailable. Try again later.', recoverable: true, debugDetails: video.error?.message ?? thumbnail.error?.message } };
  }
  return { ok: true, source: 'remote', value: { availability, demonstration: {
    id: data.id, exerciseId: data.exercise_id, title: data.title, videoUrl: video.data.signedUrl,
    thumbnailUrl: thumbnail.data.signedUrl, durationSeconds: data.duration_seconds, isPrimary: data.is_primary,
    source: data.media_source, rightsHolder: data.rights_holder, licenseName: data.license_name,
  } } };
}

export async function canManageExerciseMedia(): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const { data: { user }, error } = await client.auth.getUser();
    if (error) return false;
    const role = user?.app_metadata?.benchless_role;
    return role === 'content_editor' || role === 'content_reviewer';
  } catch {
    return false;
  }
}

export type PickedMediaFile = { uri: string; name: string; mimeType?: string; size?: number };
export type SubmitDemonstrationInput = {
  exerciseId: string; title: string; durationSeconds: number;
  source: ExerciseDemonstration['source']; rightsHolder: string; licenseName: string;
  licenseUrl: string; permissionReference: string; isPrimary: boolean; video: PickedMediaFile; thumbnail: PickedMediaFile;
};

function safeExtension(file: PickedMediaFile, allowed: string[], fallback: string): string {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? fallback;
  return allowed.includes(extension) ? extension : fallback;
}
async function fileBody(uri: string, maxBytes: number): Promise<ArrayBuffer> {
  const file = new File(uri);
  if (!file.exists) throw new Error('The selected media file is no longer available. Choose it again.');
  if (file.size > maxBytes) throw new Error(`Selected media is larger than ${Math.floor(maxBytes / (1024 * 1024))} MB.`);
  return file.arrayBuffer();
}

export async function submitExerciseDemonstration(input: SubmitDemonstrationInput): Promise<ServiceResult<{ id: string }>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: { code: 'unavailable', message: 'Supabase is not configured.', recoverable: true } };
  let user: Awaited<ReturnType<typeof client.auth.getUser>>['data']['user'];
  try {
    const auth = await client.auth.getUser();
    if (auth.error || !auth.data.user) return { ok: false, error: { code: 'unauthorized', message: 'Your content session could not be confirmed. Sign in again and retry.', recoverable: true } };
    user = auth.data.user;
  } catch {
    return { ok: false, error: { code: 'offline', message: 'Could not confirm your content session. Check your connection and retry.', recoverable: true } };
  }
  const role = user?.app_metadata?.benchless_role;
  if (!user || (role !== 'content_editor' && role !== 'content_reviewer')) {
    return { ok: false, error: { code: 'unauthorized', message: 'An authorised Benchless content editor must sign in to submit media.', recoverable: false } };
  }
  if (!input.title.trim() || !input.rightsHolder.trim() || !input.licenseName.trim() || !input.permissionReference.trim() || !Number.isInteger(input.durationSeconds) || input.durationSeconds < 1 || input.durationSeconds > 3600) {
    return { ok: false, error: { code: 'invalid', message: 'Add a title, duration, rights holder, licence, and permission reference before submitting.', recoverable: true } };
  }
  const nonce = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const videoExt = safeExtension(input.video, ['mp4', 'mov'], input.video.mimeType === 'video/quicktime' ? 'mov' : 'mp4');
  const imageExt = safeExtension(input.thumbnail, ['jpg', 'jpeg', 'png', 'webp'], 'jpg');
  const videoPath = `${input.exerciseId}/${nonce}.${videoExt}`;
  const thumbnailPath = `${input.exerciseId}/${nonce}.${imageExt}`;
  try {
    const videoFile = await fileBody(input.video.uri, 100 * 1024 * 1024);
    const videoUpload = await client.storage.from('exercise-demo-videos').upload(videoPath, videoFile, { contentType: input.video.mimeType ?? 'video/mp4', upsert: false });
    if (videoUpload.error) throw new Error(`Video upload failed: ${videoUpload.error.message}`);
    const thumbnailFile = await fileBody(input.thumbnail.uri, 10 * 1024 * 1024);
    const thumbnailUpload = await client.storage.from('exercise-demo-thumbnails').upload(thumbnailPath, thumbnailFile, { contentType: input.thumbnail.mimeType ?? 'image/jpeg', upsert: false });
    if (thumbnailUpload.error) {
      await client.storage.from('exercise-demo-videos').remove([videoPath]);
      throw new Error(`Thumbnail upload failed: ${thumbnailUpload.error.message}`);
    }
    const { data, error } = await client.from('exercise_demonstrations').insert({
      exercise_id: input.exerciseId, title: input.title.trim(), video_object_path: videoPath,
      thumbnail_object_path: thumbnailPath, duration_seconds: input.durationSeconds,
      media_source: input.source, rights_holder: input.rightsHolder.trim(), owner_user_id: user.id,
      license_name: input.licenseName.trim(), license_url: input.licenseUrl.trim() || null,
      permission_reference: input.permissionReference.trim(), allowed_use: ['mobile_app'], is_primary: input.isPrimary,
      review_status: 'pending_review', submitted_at: new Date().toISOString(), created_by: user.id,
    }).select('id').single();
    if (error || !data) {
      await Promise.all([client.storage.from('exercise-demo-videos').remove([videoPath]), client.storage.from('exercise-demo-thumbnails').remove([thumbnailPath])]);
      throw new Error(`Submission failed: ${error?.message ?? 'No submission record returned.'}`);
    }
    return { ok: true, source: 'remote', value: { id: data.id } };
  } catch (error) {
    await Promise.allSettled([
      client.storage.from('exercise-demo-videos').remove([videoPath]),
      client.storage.from('exercise-demo-thumbnails').remove([thumbnailPath]),
    ]);
    return { ok: false, error: { code: 'unknown', message: error instanceof Error ? error.message : 'Media could not be submitted.', recoverable: true } };
  }
}
