import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import type { ClientState, GameClient } from '../net/GameClient';

const GameContext = createContext<GameClient | null>(null);

export function GameProvider({ client, children }: { client: GameClient; children: ReactNode }) {
  return <GameContext.Provider value={client}>{children}</GameContext.Provider>;
}

export function useGame(): { state: ClientState; client: GameClient } {
  const client = useContext(GameContext);
  if (!client) throw new Error('useGame doit être utilisé sous <GameProvider>.');
  const state = useSyncExternalStore(client.subscribe, client.getState);
  return { state, client };
}

/** Pseudo d'un joueur à partir de son identifiant, d'après la vue du salon. */
export function useNicknames(): (id: string) => string {
  const { state } = useGame();
  const players = state.room?.players ?? [];
  return (id) => players.find((p) => p.id === id)?.nickname ?? 'Joueur inconnu';
}
