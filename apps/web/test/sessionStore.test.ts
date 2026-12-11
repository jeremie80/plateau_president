import { describe, expect, it } from 'vitest';
import { SessionStore } from '../src/net/sessionStore';

class MemoryStorage implements Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  private data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}

const session = { code: 'ABCDE', token: 'a'.repeat(32), playerId: 'p1' };

describe('mémorisation de la session', () => {
  it('garde la session de l’onglet et la dernière session du navigateur', () => {
    const tab = new MemoryStorage();
    const browser = new MemoryStorage();
    const store = new SessionStore(tab, browser);
    store.save(session, 'Ana');
    expect(store.current()).toEqual(session);
    expect(new SessionStore(new MemoryStorage(), browser).lastKnown()).toEqual({
      session,
      nickname: 'Ana',
    });
  });

  it('un nouvel onglet ne reprend pas automatiquement la session d’un autre onglet', () => {
    const browser = new MemoryStorage();
    new SessionStore(new MemoryStorage(), browser).save(session, 'Ana');
    expect(new SessionStore(new MemoryStorage(), browser).current()).toBeNull();
  });

  it('oublie la session', () => {
    const store = new SessionStore(new MemoryStorage(), new MemoryStorage());
    store.save(session, 'Ana');
    store.clear();
    expect(store.current()).toBeNull();
    expect(store.lastKnown()).toBeNull();
  });

  it('ignore des données corrompues', () => {
    const tab = new MemoryStorage();
    tab.setItem('president.session', '{pas du json');
    const browser = new MemoryStorage();
    browser.setItem('president.lastSession', JSON.stringify({ session: { code: 1 } }));
    const store = new SessionStore(tab, browser);
    expect(store.current()).toBeNull();
    expect(store.lastKnown()).toBeNull();
  });
});
