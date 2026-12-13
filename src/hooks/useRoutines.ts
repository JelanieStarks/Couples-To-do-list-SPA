/**
 * useRoutines
 * What: manage routine blocks per family member.
 * How: stores routines in localStorage and exposes helpers for UI.
 */
import { useEffect, useMemo, useState } from 'react';
import type { Routine, RoutineBlock, User } from '../types';
import { storage, STORAGE_KEYS, generateId } from '../utils';
import { createDefaultRoutineBlocks, normalizeRoutineBlocks } from '../utils/routine';
import { useAuth } from '../contexts/AuthContext';
import { isSupabaseSyncEnabled } from '../utils/supabaseClient';
import { workspaceKey, writeWorkspace } from '../data/deviceWorkspace';
import { recordWorkspaceVersion, syncWorkspaceVersions } from '../data/workspaceVersions';
import { createWorkspaceCloud } from '../sync/workspaceCloud';

const createRoutine = (owner: User): Routine => {
  const now = new Date().toISOString();
  return {
    id: generateId(),
    ownerId: owner.id,
    ownerName: owner.name,
    blocks: createDefaultRoutineBlocks(),
    createdAt: now,
    updatedAt: now,
  };
};

export const useRoutines = () => {
  const { user, partner, cloudReady, pauseCloud } = useAuth();
  const key = workspaceKey(STORAGE_KEYS.ROUTINES, user);
  const cloud = useMemo(() => user && isSupabaseSyncEnabled() ? createWorkspaceCloud(user) : null, [user]);
  const [routines, setRoutines] = useState<Record<string, Routine>>(() => {
    return storage.get<Record<string, Routine>>(key) || {};
  });

  const members = useMemo(() => {
    return [user, partner].filter(Boolean) as User[];
  }, [user, partner]);

  useEffect(() => {
    if (!members.length) return;
    setRoutines(prev => {
      const next = { ...prev };
      members.forEach(member => {
        if (!next[member.id]) {
          next[member.id] = createRoutine(member);
        }
      });
      return next;
    });
  }, [members]);

  useEffect(() => {
    if (!cloud || !cloudReady) return;
    let active = true;
    const refresh = async () => {
      if (navigator.onLine === false) return;
      try {
        const remote = await cloud.listRoutines();
        if (!active) return;
        setRoutines(previous => {
          const next = { ...previous };
          for (const routine of remote) {
            const local = next[routine.ownerId];
            if (!local || routine.updatedAt > local.updatedAt) next[routine.ownerId] = routine;
          }
          return next;
        });
      } catch { if (active) pauseCloud(); }
    };
    void refresh();
    window.addEventListener('couples:workspace-synced', refresh);
    return () => { active = false; window.removeEventListener('couples:workspace-synced', refresh); };
  }, [cloud, cloudReady, pauseCloud]);

  useEffect(() => {
    storage.set(key, routines);
  }, [key, routines]);

  const getRoutine = (ownerId: string): Routine | null => routines[ownerId] ?? null;

  const saveRoutine = (owner: User, blocks: RoutineBlock[]) => {
    const normalized = normalizeRoutineBlocks(blocks);
    if (!normalized.ok) {
      return normalized;
    }
    const now = new Date().toISOString();
    const nextRoutine: Routine = {
      id: routines[owner.id]?.id ?? generateId(),
      ownerId: owner.id,
      ownerName: owner.name,
      blocks: normalized.blocks,
      createdAt: routines[owner.id]?.createdAt ?? now,
      updatedAt: now,
    };
    try {
      if (user && cloud) recordWorkspaceVersion(user, 'routine', nextRoutine);
      writeWorkspace(key, { ...routines, [owner.id]: nextRoutine });
    } catch {
      return { ok: false, error: 'Could not save the routine on this device.' } as const;
    }
    setRoutines(prev => ({ ...prev, [owner.id]: nextRoutine }));
    if (user && cloud && cloudReady && navigator.onLine !== false) {
      void syncWorkspaceVersions(user, cloud.appendVersions).catch(() => pauseCloud());
    }

    return normalized;
  };

  return {
    members,
    getRoutine,
    saveRoutine,
  };
};
