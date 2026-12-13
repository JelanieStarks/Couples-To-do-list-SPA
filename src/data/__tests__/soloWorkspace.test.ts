import { describe, expect, it } from 'vitest';
import { workspaceKey, writeWorkspace } from '../deviceWorkspace';
import { storage, STORAGE_KEYS } from '../../utils';
import { TaskDoc } from '../../p2p/taskDoc';
import type { User, Task } from '../../types';

const solo: User = { id: 'device-solo', name: 'Solo', color: '#818cf8', inviteCode: '', createdAt: '' };
const account = { ...solo, id: 'owner', householdId: 'home' };

describe('Solo workspace', () => {
  it('retains all local records after clearing legacy keys', () => {
    for (const key of [STORAGE_KEYS.TASKS, STORAGE_KEYS.ROUTINES, STORAGE_KEYS.LIFE_MEETINGS]) {
      const local = workspaceKey(key, solo);
      expect(local).not.toBe(workspaceKey(key, account));
      writeWorkspace(local, ['offline']);
      storage.remove(key);
      expect(storage.get(workspaceKey(key, { ...solo }))).toEqual(['offline']);
      storage.remove(local);
    }
  });

  it('reopens the correct task snapshot after switching users', () => {
    const key = (user: User) => workspaceKey(STORAGE_KEYS.TASKS_YDOC, user);
    const open = (user: User) => new TaskDoc({ storageKey: key(user) });
    try {
      for (const user of [solo, account]) {
        open(user).upsert({ id: user.id, title: user.name, priority: 'A1', createdBy: user.id,
          createdAt: '2026-01-01', updatedAt: '2026-01-01', order: 1 } as Task);
      }
      expect(open(solo).getTasks().map(task => task.id)).toEqual([solo.id]);
      expect(open(account).getTasks().map(task => task.id)).toEqual([account.id]);
    } finally {
      storage.remove(key(solo));
      storage.remove(key(account));
    }
  });
});
