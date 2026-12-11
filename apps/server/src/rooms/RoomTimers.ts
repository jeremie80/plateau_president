type Handle = ReturnType<typeof setTimeout>;

/** Minuteurs d'un salon : un seul minuteur de jeu à la fois, un minuteur d'exclusion par joueur. */
export class RoomTimers {
  private gameTimer: Handle | undefined;
  private cleanupTimer: Handle | undefined;
  private readonly kickTimers = new Map<string, Handle>();
  turnDeadline: number | null = null;
  nextRoundAt: number | null = null;

  scheduleTurn(delayMs: number, onExpire: () => void): void {
    this.clearGame();
    this.turnDeadline = Date.now() + delayMs;
    this.gameTimer = setTimeout(onExpire, delayMs);
  }

  scheduleNextRound(delayMs: number, onExpire: () => void): void {
    this.clearGame();
    this.nextRoundAt = Date.now() + delayMs;
    this.gameTimer = setTimeout(onExpire, delayMs);
  }

  clearGame(): void {
    clearTimeout(this.gameTimer);
    this.gameTimer = undefined;
    this.turnDeadline = null;
    this.nextRoundAt = null;
  }

  scheduleKick(playerId: string, delayMs: number, onExpire: () => void): void {
    this.cancelKick(playerId);
    this.kickTimers.set(playerId, setTimeout(onExpire, delayMs));
  }

  cancelKick(playerId: string): void {
    clearTimeout(this.kickTimers.get(playerId));
    this.kickTimers.delete(playerId);
  }

  scheduleCleanup(delayMs: number, onExpire: () => void): void {
    this.cancelCleanup();
    this.cleanupTimer = setTimeout(onExpire, delayMs);
  }

  cancelCleanup(): void {
    clearTimeout(this.cleanupTimer);
    this.cleanupTimer = undefined;
  }

  dispose(): void {
    this.clearGame();
    this.cancelCleanup();
    for (const id of [...this.kickTimers.keys()]) this.cancelKick(id);
  }
}
