import type { User } from '../types';
import { STORAGE_KEYS, storage } from '../utils';
import { workspaceKey } from './deviceWorkspace';
import { readPendingMeetings } from './meetingOutbox';

export function exportWorkspace(user: User) {
  const versionsPrefix = workspaceKey('versions:', user);
  return {
    format: 'couples2do-workspace',
    version: 1,
    exportedAt: new Date().toISOString(),
    householdId: user.householdId ?? null,
    ownerId: user.id,
    tasks: storage.get(workspaceKey(STORAGE_KEYS.TASKS, user)) ?? [],
    routines: storage.get(workspaceKey(STORAGE_KEYS.ROUTINES, user)) ?? {},
    meetings: storage.get(workspaceKey(STORAGE_KEYS.LIFE_MEETINGS, user)) ?? [],
    pendingMeetings: readPendingMeetings(user),
    pendingVersions: Object.keys(localStorage).filter(key => key.startsWith(versionsPrefix))
      .map(key => storage.get(key)).filter(Boolean),
  };
}

export function downloadWorkspace(user: User) {
  const data = JSON.stringify(exportWorkspace(user), null, 2);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'couples2do-workspace.json';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
