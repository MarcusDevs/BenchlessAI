import { JsonRepository } from '../../data/storage/JsonRepository';
import { asyncStorageAdapter } from '../../data/storage/AsyncStorageAdapter';
import type { InjuryRecord, UserId } from '../../domain/models';

function repositoryFor(userId: UserId) {
  return new JsonRepository<InjuryRecord[]>(asyncStorageAdapter, `benchless.injuries.v1.${userId}`, 1);
}

/** Device cache is partitioned by authenticated user and is never reported as a remote save. */
export const localInjuryStore = {
  async list(userId: UserId): Promise<InjuryRecord[]> {
    return (await repositoryFor(userId).load()) ?? [];
  },
  async save(userId: UserId, record: InjuryRecord): Promise<void> {
    const repository = repositoryFor(userId);
    const records = (await repository.load()) ?? [];
    await repository.save([record, ...records.filter((item) => item.id !== record.id)]);
  },
  async replace(userId: UserId, records: InjuryRecord[]): Promise<void> {
    await repositoryFor(userId).save(records);
  },
};
