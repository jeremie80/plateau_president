type Handle = ReturnType<typeof setTimeout>;

/** Minuteurs d'un salon : un seul minuteur de jeu à la fois, un minuteur d'exclusion par joueur. */
export class RoomTimers {
  private gameTimer: Handle | undefined;
  private revealing = false;
  private cleanupTimer: Handle | undefined;
  private readonly kickTimers = new Map<string, Handle>();
  turnDeadline: number | null = null;
  nextRoundAt: number | null = null;

  scheduleTurn(delayMs: number, onExpire: () => void): void {
    this.clearGame();
    this.turnDeadline = Date.now() + delayMs;
    this.gameTimer = setTimeout(onExpire, delayMs);
  }

  /** Échéance fixe : ni les « prêt » ni les (dé)connexions ne la repoussent. */
  scheduleReveal(delayMs: number, onExpire: () => void): void {
    this.scheduleTurn(delayMs, onExpire);
    this.revealing = true;
  }

  get revealScheduled(): boolean {
    return this.revealing;
  }

  scheduleNextRound(delayMs: number, onExpire: () => void): void {
    this.clearGame();
    this.nextRoundAt = Date.now() + delayMs;
    this.gameTimer = setTimeout(onExpire, delayMs);
  }

  clearGame(): void {
    clearTimeout(this.gameTimer);
    this.gameTimer = undefined;
    this.revealing = false;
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
