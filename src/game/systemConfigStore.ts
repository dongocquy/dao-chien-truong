import {
  cloneDefaultSystemConfig,
  sanitizeSystemConfig,
  SystemConfig,
  SystemConfigEnvelope,
} from '../../shared/systemConfig';

const CONFIG_CACHE_KEY = 'red_falcon_system_config_cache_v1';

type ConfigListener = (envelope: SystemConfigEnvelope) => void;

function loadCachedEnvelope(): SystemConfigEnvelope {
  try {
    const raw = localStorage.getItem(CONFIG_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SystemConfigEnvelope>;
      if (parsed && parsed.config) {
        return {
          version: typeof parsed.version === 'number' ? parsed.version : 1,
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
          updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : 'cache',
          config: sanitizeSystemConfig(parsed.config),
        };
      }
    }
  } catch {
    // Ignore cache read failures
  }
  return {
    version: 1,
    updatedAt: new Date(0).toISOString(),
    updatedBy: 'default',
    config: cloneDefaultSystemConfig(),
  };
}

let activeEnvelope: SystemConfigEnvelope = loadCachedEnvelope();
const listeners = new Set<ConfigListener>();

export function getActiveSystemConfigEnvelope(): SystemConfigEnvelope {
  return activeEnvelope;
}

export function getActiveSystemConfig(): SystemConfig {
  return activeEnvelope.config;
}

export function applySystemConfigEnvelope(next: SystemConfigEnvelope): void {
  const sanitized: SystemConfigEnvelope = {
    version: Number(next.version) || 1,
    updatedAt: next.updatedAt || new Date().toISOString(),
    updatedBy: next.updatedBy || 'server',
    config: sanitizeSystemConfig(next.config),
  };

  const prevJson = JSON.stringify(activeEnvelope.config);
  const nextJson = JSON.stringify(sanitized.config);
  const changed = prevJson !== nextJson || activeEnvelope.version !== sanitized.version;

  activeEnvelope = sanitized;

  try {
    localStorage.setItem(CONFIG_CACHE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors
  }

  if (changed) {
    for (const listener of listeners) {
      listener(activeEnvelope);
    }
  }
}

export function subscribeSystemConfig(listener: ConfigListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function fetchLatestSystemConfig(): Promise<SystemConfigEnvelope> {
  try {
    const response = await fetch('/api/config', {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      return activeEnvelope;
    }
    const payload = (await response.json()) as SystemConfigEnvelope;
    if (payload && payload.config) {
      applySystemConfigEnvelope(payload);
    }
  } catch {
    // Offline or network error: keep cached envelope for seamless PWA offline play
  }
  return activeEnvelope;
}
