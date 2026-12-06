import type { LifeMeeting, Routine, Task, User } from '../types';
import { fetchLifeMeetings, subscribeToLifeMeetings, upsertLifeMeeting } from '../data/lifeMeetingRepository';
import type { WorkspaceVersion } from '../data/workspaceVersions';
import { SupabaseSync } from './supabaseSync';
import { getSupabaseClient } from '../utils/supabaseClient';

export interface WorkspaceCloud {
  tasks: {
    fetchTasks(): Promise<Task[]>;
    mergeAndUpload(tasks: Task[]): Promise<Task[]>;
    subscribe(onChange: (tasks: Task[]) => void, onError?: (error: Error) => void): () => void;
  };
  appendVersions(versions: WorkspaceVersion[]): Promise<void>;
  listRoutines(): Promise<Routine[]>;
  meetings: {
    list(): Promise<LifeMeeting[]>;
    save(draft: LifeMeeting, base: LifeMeeting | null): Promise<LifeMeeting>;
    subscribe(onChange: () => void, onError?: (error: Error) => void): () => void;
  };
}

export function createWorkspaceCloud(user: User): WorkspaceCloud | null {
  const client = getSupabaseClient();
  const householdId = user.householdId;
  if (!client || !householdId) return null;
  return {
    tasks: new SupabaseSync(householdId, user.id),
    async appendVersions(versions) {
      const { error } = await client.from('workspace_versions').upsert(versions.map(version => ({
        household_id: householdId, operation_id: version.id, author_id: user.id,
        entity_type: version.kind, entity_id: version.entityId, payload: version.payload,
      })), { onConflict: 'household_id,operation_id', ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    },
    async listRoutines() {
      const results: Routine[] = [];
      for (let offset = 0; ; offset += 200) {
        const { data, error } = await client.from('workspace_versions').select('payload')
          .eq('household_id', householdId).eq('entity_type', 'routine')
          .order('recorded_at', { ascending: false }).order('operation_id').range(offset, offset + 199);
        if (error) throw new Error(error.message);
        results.push(...data.map(row => row.payload as Routine));
        if (data.length < 200) return results;
      }
    },
    meetings: {
      list: () => fetchLifeMeetings(client, householdId),
      save: (draft, base) => upsertLifeMeeting(client, draft, base),
      subscribe: (onChange, onError) => subscribeToLifeMeetings(client, householdId, onChange, onError),
    },
  };
}
