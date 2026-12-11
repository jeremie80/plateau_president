export type PlayerId = string;
export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 15;

export function assertPlayerCount(count: number): void {
  if (count < MIN_PLAYERS || count > MAX_PLAYERS) {
    throw new RangeError(`Il faut de ${MIN_PLAYERS} à ${MAX_PLAYERS} joueurs (reçu : ${count}).`);
  }
}
