import type { InjuryRecord, UserId } from '../../domain/models';
import type { ServiceResult } from '../../services/contracts';
import { getSupabaseClient } from '../auth/supabaseClient';
import { localInjuryStore } from './localInjuryStore';

type InjuryRow = {
  id: string;
  user_id: string;
  area: InjuryRecord['area'];
  side: InjuryRecord['side'];
  status: InjuryRecord['status'];
  safety_outcome: InjuryRecord['safetyOutcome'];
  record: Omit<InjuryRecord, 'syncPending'>;
  updated_at: string;
};

function errorResult<T>(message: string, code: 'offline' | 'unknown' | 'unauthorized' = 'unknown'): ServiceResult<T> {
  return { ok: false, error: { code, message, recoverable: true } };
}

function sortNewest(records: InjuryRecord[]) {
  return [...records].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

function mergeRecords(remote: InjuryRecord[], local: InjuryRecord[]) {
  const byId = new Map(remote.map((record) => [record.id, record]));
  for (const record of local) {
    const current = byId.get(record.id);
    if (!current || record.syncPending || Date.parse(record.updatedAt) > Date.parse(current.updatedAt)) byId.set(record.id, record);
  }
  return sortNewest([...byId.values()]);
}

export const injuryService = {
  async list(userId: UserId): Promise<ServiceResult<InjuryRecord[]>> {
    const local = await localInjuryStore.list(userId);
    const supabase = getSupabaseClient();
    if (!supabase) return { ok: true, value: local, source: 'local-preview' };
    try {
      const { data, error } = await supabase.from('injury_records')
        .select('id,user_id,area,side,status,safety_outcome,record,updated_at')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false });
      if (error) {
        const message = error.code === '42P01' || error.code === 'PGRST205'
          ? 'The injury_records table is missing. Apply migration 202611280001_injury_records.sql. Your local injury records are still saved on this device.'
          : 'Could not sync injury history. Your saved records remain on this device; retry when connected.';
        if (local.length) {
          const pending = local.map((record) => ({ ...record, syncPending: true }));
          await localInjuryStore.replace(userId, pending);
          return { ok: true, value: pending, source: 'local-preview', warning: message };
        }
        return errorResult(message, 'offline');
      }
      const remote = ((data ?? []) as InjuryRow[]).map((row) => ({ ...row.record, id: row.id, userId: row.user_id, area: row.area, side: row.side, status: row.status, safetyOutcome: row.safety_outcome, updatedAt: row.updated_at, syncPending: false }));
      const merged = mergeRecords(remote, local);
      await localInjuryStore.replace(userId, merged);
      return { ok: true, value: merged, source: 'remote' };
    } catch {
      if (local.length) {
        const pending = local.map((record) => ({ ...record, syncPending: true }));
        await localInjuryStore.replace(userId, pending);
        return { ok: true, value: pending, source: 'local-preview', warning: 'Could not reach injury history. Your local answers remain saved on this device.' };
      }
      return errorResult('Could not reach injury history. Your local answers remain saved on this device.', 'offline');
    }
  },

  async save(userId: UserId, record: InjuryRecord): Promise<ServiceResult<InjuryRecord>> {
    const localRecord = { ...record, userId, updatedAt: new Date().toISOString(), syncPending: true };
    try {
      await localInjuryStore.save(userId, localRecord);
    } catch {
      return errorResult('Could not save this injury update on the device. Nothing was changed; keep this screen open and retry.', 'unknown');
    }
    const supabase = getSupabaseClient();
    if (!supabase) return { ok: true, value: localRecord, source: 'local-preview' };
    try {
      const { data, error } = await supabase.from('injury_records').upsert({
        id: localRecord.id,
        user_id: userId,
        area: localRecord.area,
        side: localRecord.side,
        status: localRecord.status,
        safety_outcome: localRecord.safetyOutcome,
        record: { ...localRecord, syncPending: undefined },
        updated_at: localRecord.updatedAt,
      }, { onConflict: 'id' }).select('id,user_id,area,side,status,safety_outcome,record,updated_at').single();
      if (error || !data) {
        const message = error?.code === '42P01' || error?.code === 'PGRST205'
          ? 'The injury_records table is missing. Apply migration 202611280001_injury_records.sql. Your record is saved on this device.'
          : 'Injury history is saved on this device but could not sync. Retry when your connection is available.';
        return { ok: true, value: localRecord, source: 'local-preview', warning: message };
      }
      const row = data as InjuryRow;
      const saved = { ...row.record, id: row.id, userId: row.user_id, area: row.area, side: row.side, status: row.status, safetyOutcome: row.safety_outcome, updatedAt: row.updated_at, syncPending: false };
      await localInjuryStore.save(userId, saved);
      return { ok: true, value: saved, source: 'remote' };
    } catch {
      return { ok: true, value: localRecord, source: 'local-preview', warning: 'Injury history is saved on this device but could not sync. Retry when your connection is available.' };
    }
  },
};
