import type { User } from '../types';
import { STORAGE_KEYS, storage } from '../utils';

const prefix = 'couples-workspace:';
const deviceKey = prefix + 'active-device';

export type DeviceWorkspace = { backend: string; user: User; partner: User | null };

export function readDeviceWorkspace(backend?: string): DeviceWorkspace | null {
  const saved = storage.get<DeviceWorkspace>(deviceKey);
  return backend && saved?.backend === backend && saved.user?.householdId ? saved : null;
}

export function rememberDeviceWorkspace(workspace: DeviceWorkspace) {
  storage.set(deviceKey, workspace);
}

export function forgetDeviceWorkspace() {
  storage.remove(deviceKey);
}

export function workspaceKey(key: string, user?: User | null): string {
  if (user?.id === 'device-solo') return prefix + 'solo:' + key;
  if (!user?.householdId) return key;
  return prefix + user.householdId + ':' + user.id + ':' + key;
}

export function migrateDeviceWorkspace(user: User, previous: User | null) {
  if (!user.householdId || user.id !== previous?.id || user.householdId !== previous.householdId) return;
  for (const key of [STORAGE_KEYS.TASKS, STORAGE_KEYS.ROUTINES, STORAGE_KEYS.LIFE_MEETINGS]) {
    const scoped = workspaceKey(key, user);
    const legacy = localStorage.getItem(key);
    if (legacy !== null && localStorage.getItem(scoped) === null) localStorage.setItem(scoped, legacy);
  }
}

export function writeWorkspace<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}
