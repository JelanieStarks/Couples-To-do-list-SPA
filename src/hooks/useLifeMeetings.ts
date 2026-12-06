import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LifeMeeting } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { workspaceKey } from '../data/deviceWorkspace';
import { enqueueMeeting, readPendingMeetings, syncMeetingOutbox } from '../data/meetingOutbox';
import { createWorkspaceCloud } from '../sync/workspaceCloud';
import { generateUuid, STORAGE_KEYS, storage, toLocalDateString } from '../utils';
import { isSupabaseSyncEnabled } from '../utils/supabaseClient';

const sortMeetings = (meetings: LifeMeeting[]) => (
  [...meetings].sort((a, b) => b.meetingDate.localeCompare(a.meetingDate))
);

export const useLifeMeetings = () => {
  const { user, cloudReady } = useAuth();
  const cloud = useMemo(() => user && isSupabaseSyncEnabled() ? createWorkspaceCloud(user) : null, [user]);
  const remoteEnabled = Boolean(cloud);
  const cacheKey = workspaceKey(STORAGE_KEYS.LIFE_MEETINGS, user);
  const householdId = user?.householdId ?? (user ? `demo-${user.id}` : '');
  const [meetings, setMeetings] = useState<LifeMeeting[]>(() => (
    sortMeetings([
      ...((storage.get<LifeMeeting[]>(cacheKey) ?? []).filter(item => !user || !readPendingMeetings(user)[item.id])),
      ...(user ? Object.values(readPendingMeetings(user)).map(item => item.draft) : []),
    ])
  ));
  const [isLoading, setIsLoading] = useState(remoteEnabled);
  const [error, setError] = useState<string | null>(null);
  const meetingsRef = useRef(meetings);

  const persist = useCallback((incoming: LifeMeeting[]) => {
    const next = new Map(meetingsRef.current.map(meeting => [meeting.id, meeting]));
    const pending = user ? readPendingMeetings(user) : {};
    for (const meeting of incoming) {
      if (pending[meeting.id]) continue;
      const saved = next.get(meeting.id);
      if (!saved || (meeting.syncRevision ?? 0) >= (saved.syncRevision ?? 0)) next.set(meeting.id, meeting);
    }
    const sorted = sortMeetings([...next.values()]);
    meetingsRef.current = sorted;
    setMeetings(sorted);
    storage.set(cacheKey, sorted);
  }, [cacheKey, user]);

  const refresh = useCallback(async () => {
    if (!cloud || !cloudReady || !user || navigator.onLine === false) {
      setIsLoading(false);
      return;
    }
    try {
      await syncMeetingOutbox(user, cloud.meetings.save);
      const remote = await cloud.meetings.list();
      persist(remote);
      setError(null);
    } catch (refreshError) {
      setError((refreshError as Error).message);
    } finally {
      setIsLoading(false);
    }
  }, [cloud, cloudReady, persist, user]);

  useEffect(() => {
    if (!cloud || !cloudReady || !user) {
      setIsLoading(false);
      return;
    }
    void refresh();
    const unsubscribe = cloud.meetings.subscribe(() => void refresh(), nextError => setError(nextError.message));
    window.addEventListener('online', refresh);
    window.addEventListener('couples:workspace-synced', refresh);
    return () => {
      unsubscribe();
      window.removeEventListener('online', refresh);
      window.removeEventListener('couples:workspace-synced', refresh);
    };
  }, [cloud, cloudReady, refresh, user]);

  const createMeeting = useCallback((): LifeMeeting | null => {
    if (!user || !householdId) return null;
    const now = new Date().toISOString();
    return {
      id: generateUuid(),
      householdId,
      title: `Life Meeting · ${toLocalDateString(new Date())}`,
      meetingDate: toLocalDateString(new Date()),
      status: 'draft',
      checkIn: {},
      gratitude: [],
      agenda: [],
      decisions: [],
      actionItems: [],
      goals: [],
      notes: '',
      createdBy: user.id,
      createdAt: now,
      updatedAt: now,
    };
  }, [householdId, user]);

  const saveMeeting = useCallback(async (meeting: LifeMeeting, base: LifeMeeting | null): Promise<LifeMeeting> => {
    const pending = { ...meeting, updatedAt: new Date().toISOString() };
    if (!cloud || !user) {
      persist([pending]);
      setError(null);
      return pending;
    }
    const local = enqueueMeeting(user, pending, base);
    const next = sortMeetings([...meetingsRef.current.filter(item => item.id !== local.id), local]);
    meetingsRef.current = next;
    setMeetings(next);
    storage.set(cacheKey, next);
    if (cloudReady && navigator.onLine !== false) {
      try {
        const saved = await syncMeetingOutbox(user, cloud.meetings.save);
        persist(saved);
        setError(null);
        return saved.find(item => item.id === pending.id) ?? local;
      } catch {
        setError('Saved on this device. Meeting changes are waiting to sync.');
      }
    }
    return local;
  }, [cacheKey, cloud, cloudReady, persist, user]);

  return { meetings: meetings.filter(meeting => meeting.householdId === householdId), isLoading, error, createMeeting, saveMeeting, remoteEnabled };
};
