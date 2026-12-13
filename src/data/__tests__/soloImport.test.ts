import { it, expect, afterEach } from 'vitest';
import { soloOffer } from '../soloImport';
import { readPendingMeetings } from '../meetingOutbox';
import { workspaceKey, writeWorkspace } from '../deviceWorkspace';
import { STORAGE_KEYS, storage } from '../../utils';
import type { User, Task } from '../../types';

afterEach(() => localStorage.clear());

it('requires consent, preserves originals and copies each item only once', () => {
  const user: User = { id: 'a', householdId: 'h', name: 'A', createdAt: '', inviteCode: '', color: '' };
  const solo = { ...user, id: 'device-solo', householdId: undefined };
  const source = workspaceKey(STORAGE_KEYS.TASKS, solo);
  const destination = workspaceKey(STORAGE_KEYS.TASKS, user);
  writeWorkspace(source, [{ id: 't' }, { id: 'deleted', deletedAt: 'yesterday' }]);
  writeWorkspace(destination, [{ id: 'existing' }]);
  writeWorkspace(workspaceKey(STORAGE_KEYS.LIFE_MEETINGS, solo), [{
    id: 'm', agenda: [{ authorId: solo.id }], gratitude: [], decisions: [], checkIn: { [solo.id]: { mood: '🙂' } },
  }]);
  const routines = workspaceKey(STORAGE_KEYS.ROUTINES, user);
  writeWorkspace(routines, { a: { id: 'mine' }, b: { id: 'partner' } });
  writeWorkspace(workspaceKey(STORAGE_KEYS.ROUTINES, solo), { [solo.id]: { createdAt: 'one', updatedAt: 'two', blocks: [] } });
  const offer = soloOffer(user)!;
  expect(offer.tasks).toBe(1);
  expect(storage.get(destination)).toEqual([{ id: 'existing' }]);
  expect(readPendingMeetings(user)).toEqual({});
  offer.copy(false);
  expect(storage.get(routines)).toEqual({ a: { id: 'mine' }, b: { id: 'partner' } });
  expect(storage.get<Task[]>(destination)?.[1].createdBy).toBe('a');
  expect(Object.values(readPendingMeetings(user))[0].draft).toMatchObject({
    householdId: 'h', createdBy: 'a', agenda: [{ authorId: 'a' }], checkIn: { a: { mood: '🙂' } },
  });
  soloOffer(user)!.copy(true);
  expect(storage.get(routines)).toMatchObject({ a: { ownerId: 'a' }, b: { id: 'partner' } });
  expect(soloOffer(user)).toBeNull();
  expect(storage.get(source)).toHaveLength(2);
  expect(storage.get(destination)).toHaveLength(2);
});
