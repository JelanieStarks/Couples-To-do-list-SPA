import type { Task, Routine, LifeMeeting, User } from '../types';
import { storage, STORAGE_KEYS, generateUuid } from '../utils';
import { workspaceKey, writeWorkspace } from './deviceWorkspace';
import { enqueueMeeting, readPendingMeetings } from './meetingOutbox';
import { recordWorkspaceVersion } from './workspaceVersions';

const solo: User = { id: 'device-solo', name: 'Solo', color: '', createdAt: '', inviteCode: '' };
export function soloOffer(user: User) {
  if (!user.householdId || user.id === solo.id) return null;
  const read = <T,>(key: string) => storage.get<T>(workspaceKey(key, solo));
  const receipt = workspaceKey('solo-imports', user);
  const imported = new Set(storage.get<string[]>(receipt) ?? []);
  const tasks = (read<Task[]>(STORAGE_KEYS.TASKS) ?? [])
    .filter(t => !t.deletedAt && !imported.has('task-' + t.id));
  const meetings = (read<LifeMeeting[]>(STORAGE_KEYS.LIFE_MEETINGS) ?? [])
    .filter(m => !imported.has('meeting-' + m.id));
  const saved = read<Record<string, Routine>>(STORAGE_KEYS.ROUTINES)?.[solo.id];
  const routine = saved && saved.updatedAt !== saved.createdAt && !imported.has('routine-' + saved.updatedAt) ? saved : null;
  if (!tasks.length && !meetings.length && !routine) return null;

  const householdId = user.householdId;
  function copy(includeRoutine: boolean) {
    const done = (key: string) => {
      imported.add(key);
      writeWorkspace(receipt, [...imported]);
    };
    const now = new Date().toISOString();
    const taskKey = workspaceKey(STORAGE_KEYS.TASKS, user);
    const current = storage.get<Task[]>(taskKey) ?? [];
    const pending = readPendingMeetings(user);
    const existing = storage.get<LifeMeeting[]>(workspaceKey(STORAGE_KEYS.LIFE_MEETINGS, user)) ?? [];
    for (const task of tasks) {
      const key = 'task-' + task.id;
      if (imported.has(key)) continue;
      // Use a stable ID per destination so interrupted copies can be retried.
      const id = user.id + '-solo-' + task.id;
      if (!current.some(item => item.id === id)) {
        const next: Task = { ...task, id, createdBy: user.id, assignedTo: user.id,
          sharedWith: undefined, assignment: 'me', updatedAt: now };
        recordWorkspaceVersion(user, 'task', next);
        current.push(next);
        writeWorkspace(taskKey, current);
      }
      done(key);
    }
    for (const meeting of meetings) {
      const key = 'meeting-' + meeting.id;
      if (imported.has(key)) continue;
      const mapping = receipt + ':' + key;
      const id = storage.get<string>(mapping) || generateUuid();
      writeWorkspace(mapping, id);
      const check = meeting.checkIn[solo.id];
      const entries = (items: LifeMeeting['agenda']) => items.map(item => ({ ...item, authorId: user.id }));
      if (!pending[id] && !existing.some(item => item.id === id)) {
        enqueueMeeting(user, { ...meeting, id, householdId, createdBy: user.id,
          syncRevision: undefined, updatedAt: now, checkIn: check ? { [user.id]: check } : {},
          agenda: entries(meeting.agenda), decisions: entries(meeting.decisions),
          gratitude: entries(meeting.gratitude) }, null);
      }
      done(key);
    }
    if (routine && includeRoutine) {
      const key = workspaceKey(STORAGE_KEYS.ROUTINES, user);
      const all = storage.get<Record<string, Routine>>(key) ?? {};
      const next = { ...routine, id: all[user.id]?.id ?? generateUuid(), ownerId: user.id,
        ownerName: user.name, updatedAt: now };
      recordWorkspaceVersion(user, 'routine', next);
      writeWorkspace(key, { ...all, [user.id]: next });
      done('routine-' + routine.updatedAt);
    }
  }
  return { tasks: tasks.length, meetings: meetings.length, routine: Boolean(routine), copy };
}
