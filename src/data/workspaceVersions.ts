import type { Routine, Task, User } from '../types';
import { workspaceKey, writeWorkspace } from './deviceWorkspace';
import { generateUuid, storage } from '../utils';

export type WorkspaceVersion = {
  id: string; kind: 'task' | 'routine'; entityId: string; payload: Task | Routine;
};
const prefix = (user: User) => workspaceKey('versions:', user);

export function recordWorkspaceVersion(user: User, kind: WorkspaceVersion['kind'], payload: Task | Routine) {
  if (!user.householdId) return;
  const id = generateUuid();
  const entityId = kind === 'routine' ? (payload as Routine).ownerId : payload.id;
  writeWorkspace(prefix(user) + id, { id, kind, entityId, payload });
}

export function pendingTaskVersions(user: User): Task[] {
  if (!user.householdId) return [];
  return Object.keys(localStorage).filter(key => key.startsWith(prefix(user))).flatMap(key => {
    const version = storage.get<WorkspaceVersion>(key);
    return version?.kind === 'task' ? [version.payload as Task] : [];
  });
}

export async function syncWorkspaceVersions(user: User, append: (versions: WorkspaceVersion[]) => Promise<void>) {
  const keys = Object.keys(localStorage).filter(key => key.startsWith(prefix(user)));
  for (let start = 0; start < keys.length; start += 50) {
    const items = keys.slice(start, start + 50).flatMap(key => {
      const version = storage.get<WorkspaceVersion>(key);
      return version ? [{ key, version }] : [];
    });
    if (!items.length) continue;
    await append(items.map(item => item.version));
    for (const item of items) storage.remove(item.key);
  }
}
