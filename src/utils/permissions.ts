export type PermStatus = 'idle' | 'allow' | 'while_using' | 'denied';
export type PermKey = 'location' | 'maps' | 'audio' | 'camera' | 'notifications';

export interface DevicePermissions {
  location: PermStatus;
  maps: PermStatus;
  audio: PermStatus;
  camera: PermStatus;
  notifications: PermStatus;
  prompted: boolean;
}

export const PERM_STORAGE_KEY = 'aquafarm_device_permissions_v2';

function normalizeStoredStatus(val: unknown): PermStatus {
  if (val === 'allow' || val === 'granted') return 'allow';
  if (val === 'while_using') return 'while_using';
  if (val === 'denied') return 'denied';
  return 'idle';
}

export function loadPermissions(): DevicePermissions {
  try {
    const raw = window.localStorage.getItem(PERM_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<PermKey | 'prompted', unknown>>;
      return {
        location: normalizeStoredStatus(parsed.location),
        maps: normalizeStoredStatus(parsed.maps),
        audio: normalizeStoredStatus(parsed.audio),
        camera: normalizeStoredStatus(parsed.camera),
        notifications: normalizeStoredStatus(parsed.notifications),
        prompted: Boolean(parsed.prompted),
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    location: 'idle',
    maps: 'idle',
    audio: 'idle',
    camera: 'idle',
    notifications: 'idle',
    prompted: false,
  };
}

export function savePermissions(perms: DevicePermissions): void {
  try {
    window.localStorage.setItem(PERM_STORAGE_KEY, JSON.stringify(perms));
  } catch {
    // ignore storage errors
  }
}

export function setPermissionStatus(key: PermKey, status: PermStatus): DevicePermissions {
  const current = loadPermissions();
  const next: DevicePermissions = { ...current, [key]: status };
  savePermissions(next);
  return next;
}

export function isPermissionDenied(key: PermKey): boolean {
  return loadPermissions()[key] === 'denied';
}

export function isPermissionAllowed(key: PermKey): boolean {
  const s = loadPermissions()[key];
  return s === 'allow' || s === 'while_using';
}
