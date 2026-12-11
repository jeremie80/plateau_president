import type { Session } from '@president/protocol';

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const TAB_KEY = 'president.session';
const BROWSER_KEY = 'president.lastSession';

export interface KnownSession {
  readonly session: Session;
  readonly nickname: string;
}

/**
 * La session vit dans le stockage de l'onglet (reprise automatique après rechargement, plusieurs
 * joueurs possibles dans un même navigateur). La dernière session est aussi gardée pour le
 * navigateur, mais n'est reprise que sur demande explicite.
 */
export class SessionStore {
  constructor(
    private readonly tab: KeyValueStorage,
    private readonly browser: KeyValueStorage,
  ) {}

  save(session: Session, nickname: string): void {
    this.tab.setItem(TAB_KEY, JSON.stringify(session));
    this.browser.setItem(BROWSER_KEY, JSON.stringify({ session, nickname }));
  }

  current(): Session | null {
    const value = readJson(this.tab, TAB_KEY);
    return isSession(value) ? value : null;
  }

  lastKnown(): KnownSession | null {
    const value = readJson(this.browser, BROWSER_KEY) as Partial<KnownSession> | null;
    return value && isSession(value.session) && typeof value.nickname === 'string'
      ? { session: value.session, nickname: value.nickname }
      : null;
  }

  clear(): void {
    this.tab.removeItem(TAB_KEY);
    this.browser.removeItem(BROWSER_KEY);
  }
}

function readJson(storage: KeyValueStorage, key: string): unknown {
  const raw = storage.getItem(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    storage.removeItem(key);
    return null;
  }
}

function isSession(value: unknown): value is Session {
  const candidate = value as Partial<Session> | null;
  return (
    typeof candidate?.code === 'string' &&
    typeof candidate.token === 'string' &&
    typeof candidate.playerId === 'string'
  );
}
