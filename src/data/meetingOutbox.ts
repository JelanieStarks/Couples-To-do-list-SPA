import type { LifeMeeting, User } from '../types';
import { mergeLifeMeeting } from './mergeLifeMeeting';
import { workspaceKey, writeWorkspace } from './deviceWorkspace';
import { STORAGE_KEYS, generateUuid, storage } from '../utils';

type PendingMeeting = { base: LifeMeeting | null; draft: LifeMeeting; revision: string };
type Queue = Record<string, PendingMeeting>;
type PushMeeting = (draft: LifeMeeting, base: LifeMeeting | null) => Promise<LifeMeeting>;
const pendingKey = (user: User) => workspaceKey('meeting-outbox', user);
const cacheKey = (user: User) => workspaceKey(STORAGE_KEYS.LIFE_MEETINGS, user);

export function readPendingMeetings(user: User) {
  return storage.get<Queue>(pendingKey(user)) ?? {};
}

export function enqueueMeeting(user: User, draft: LifeMeeting, base: LifeMeeting | null) {
  const queue = readPendingMeetings(user);
  const existing = queue[draft.id];
  const merged = existing ? mergeLifeMeeting(base, draft, existing.draft) : draft;
  const version = { ...merged, updatedAt: draft.updatedAt };
  writeWorkspace(pendingKey(user), { ...queue, [draft.id]: {
    base: existing ? existing.base : base, draft: version, revision: generateUuid(),
  } });
  return version;
}

const active = new Map<string, Promise<LifeMeeting[]>>();

export function syncMeetingOutbox(user: User, push: PushMeeting): Promise<LifeMeeting[]> {
  const key = pendingKey(user);
  const ongoing = active.get(key);
  if (ongoing) return ongoing;
  const work = (async () => {
    const acknowledged: LifeMeeting[] = [];
    for (const pending of Object.values(readPendingMeetings(user))) {
      if (pending.draft.householdId !== user.householdId) continue;
      const saved = await push(pending.draft, pending.base);
      const latest = readPendingMeetings(user);
      const current = latest[saved.id];
      if (current?.revision !== pending.revision) {
        if (current) {
          latest[saved.id] = {
            ...current, base: saved, draft: { ...mergeLifeMeeting(pending.draft, current.draft, saved), updatedAt: current.draft.updatedAt },
          };
          writeWorkspace(key, latest);
        }
        continue;
      }
      const cached = storage.get<LifeMeeting[]>(cacheKey(user)) ?? [];
      writeWorkspace(cacheKey(user), [...cached.filter(item => item.id !== saved.id), saved]);
      delete latest[saved.id];
      writeWorkspace(key, latest);
      acknowledged.push(saved);
    }
    return acknowledged;
  })().finally(() => active.delete(key));
  active.set(key, work);
  return work;
}
