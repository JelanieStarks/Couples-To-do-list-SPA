import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LifeMeeting, User } from '../../types';
import { migrateDeviceWorkspace, readDeviceWorkspace, rememberDeviceWorkspace, workspaceKey } from '../deviceWorkspace';
import { enqueueMeeting, readPendingMeetings, syncMeetingOutbox } from '../meetingOutbox';
import { STORAGE_KEYS, storage } from '../../utils';

const user: User = { id: 'original', householdId: 'house', name: 'User', inviteCode: 'TEST', color: '#000', createdAt: '' };
const meeting: LifeMeeting = {
  id: 'meeting', householdId: 'house', title: 'Weekend', meetingDate: '2026-12-06',
  status: 'draft', checkIn: {}, gratitude: [], agenda: [], decisions: [], actionItems: [],
  goals: [], notes: 'Offline note', createdBy: user.id, createdAt: '', updatedAt: '2026-12-06T16:00:00Z',
};

beforeEach(() => localStorage.clear());

describe('offline workspace', () => {
  it('opens only a saved workspace for the configured service', () => {
    rememberDeviceWorkspace({ backend: 'service-a', user, partner: null });
    expect(readDeviceWorkspace('service-a')?.user.id).toBe(user.id);
    expect(readDeviceWorkspace('service-b')).toBeNull();
  });

  it('migrates legacy values only for the matching account and household', () => {
    storage.set(STORAGE_KEYS.TASKS, [{ id: 'existing' }]);
    migrateDeviceWorkspace(user, { ...user, householdId: 'other' });
    expect(storage.get(workspaceKey(STORAGE_KEYS.TASKS, user))).toBeNull();
    migrateDeviceWorkspace(user, user);
    expect(storage.get(workspaceKey(STORAGE_KEYS.TASKS, user))).toEqual([{ id: 'existing' }]);
  });

  it('keeps a failed meeting save queued and retries it under the same ID', async () => {
    enqueueMeeting(user, meeting, null);
    const push = vi.fn().mockRejectedValueOnce(new Error('Connection unavailable'))
      .mockResolvedValueOnce({ ...meeting, syncRevision: 1 });
    await expect(syncMeetingOutbox(user, push)).rejects.toThrow('Connection unavailable');
    expect(readPendingMeetings(user).meeting.draft.notes).toBe('Offline note');
    expect(readPendingMeetings({ ...user, id: 'different' })).toEqual({});
    await expect(syncMeetingOutbox(user, push)).resolves.toHaveLength(1);
    expect(push).toHaveBeenLastCalledWith(meeting, null);
    expect(readPendingMeetings(user)).toEqual({});
  });
});
