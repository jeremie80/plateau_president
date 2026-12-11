import {
  applyAction,
  createGame,
  endGame,
  err,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ok,
  projectForPlayer,
  startNextRound,
  timeoutActions,
  type GameAction,
  type GameState,
  type Result,
  type Rng,
} from '@president/engine';
import {
  defaultSettings,
  gameRulesFrom,
  type AckError,
  type GameSettings,
  type RoomStatus,
  type RoomView,
  type TableView,
} from '@president/protocol';
import { roomError } from './errors';
import type { IdFactory } from './ids';

export interface RoomPlayer {
  readonly id: string;
  readonly nickname: string;
  /** Secret de reconnexion ; renouvelé quand la place est reprise par pseudo. */
  token: string;
  connected: boolean;
  /** A quitté la partie en cours : sa place est conservée jusqu'au retour au salon. */
  left: boolean;
}

type RoomResult<T = null> = Result<T, AckError>;

export class Room {
  private readonly roster: RoomPlayer[] = [];
  private currentSettings: GameSettings = defaultSettings();
  private currentGame: GameState | null = null;

  constructor(
    readonly code: string,
    private readonly ids: IdFactory,
  ) {}

  get players(): readonly RoomPlayer[] {
    return this.roster;
  }

  get hostId(): string | undefined {
    return this.roster[0]?.id;
  }

  get status(): RoomStatus {
    return this.currentGame ? 'playing' : 'lobby';
  }

  get game(): GameState | null {
    return this.currentGame;
  }

  get settings(): GameSettings {
    return this.currentSettings;
  }

  /** Un pseudo déjà présent reprend sa place si son joueur est déconnecté (pas de comptes : le pseudo fait foi). */
  join(nickname: string): RoomResult<RoomPlayer> {
    const existing = this.findByNickname(nickname);
    if (existing) return this.reclaim(existing);
    if (this.currentGame)
      return err(roomError('GAME_IN_PROGRESS', 'Une partie est déjà en cours.'));
    if (this.roster.length >= MAX_PLAYERS) {
      return err(roomError('ROOM_FULL', `Le salon est complet (${MAX_PLAYERS} joueurs).`));
    }
    const player: RoomPlayer = {
      id: this.ids.playerId(),
      nickname,
      token: this.ids.token(),
      connected: true,
      left: false,
    };
    this.roster.push(player);
    return ok(player);
  }

  private findByNickname(nickname: string): RoomPlayer | undefined {
    const wanted = nickname.toLocaleLowerCase('fr');
    return this.roster.find((p) => p.nickname.toLocaleLowerCase('fr') === wanted);
  }

  private reclaim(player: RoomPlayer): RoomResult<RoomPlayer> {
    if (player.connected) {
      const message = this.currentGame
        ? `${player.nickname} est déjà à la table : ce pseudo est utilisé par un joueur connecté.`
        : 'Ce pseudo est déjà pris dans ce salon.';
      return err(roomError('NICKNAME_TAKEN', message));
    }
    player.token = this.ids.token();
    player.connected = true;
    player.left = false;
    return ok(player);
  }

  /** En salon, le joueur est retiré (l'hôte passe au suivant) ; en partie, sa place est gardée. */
  leave(playerId: string): void {
    const player = this.find(playerId);
    if (!player) return;
    if (this.currentGame) {
      player.connected = false;
      player.left = true;
      return;
    }
    this.roster.splice(this.roster.indexOf(player), 1);
  }

  setConnected(playerId: string, connected: boolean): void {
    const player = this.find(playerId);
    if (player) player.connected = connected;
  }

  isEmpty(): boolean {
    return this.roster.length === 0;
  }

  allDisconnected(): boolean {
    return this.roster.every((p) => !p.connected);
  }

  findByToken(token: string): RoomPlayer | undefined {
    return this.roster.find((p) => p.token === token);
  }

  find(playerId: string): RoomPlayer | undefined {
    return this.roster.find((p) => p.id === playerId);
  }

  updateSettings(playerId: string, settings: GameSettings): RoomResult {
    const check = this.checkHostInLobby(playerId);
    if (!check.ok) return check;
    this.currentSettings = settings;
    return ok(null);
  }

  start(playerId: string, rng: Rng): RoomResult {
    const check = this.checkHostInLobby(playerId);
    if (!check.ok) return check;
    if (this.roster.length < MIN_PLAYERS) {
      return err(roomError('NOT_ENOUGH_PLAYERS', `Il faut au moins ${MIN_PLAYERS} joueurs.`));
    }
    const playerIds = this.roster.map((p) => p.id);
    this.currentGame = createGame(
      playerIds,
      gameRulesFrom(this.currentSettings, playerIds.length),
      rng,
    );
    return ok(null);
  }

  act(action: GameAction): RoomResult {
    if (!this.currentGame) return err(roomError('NO_GAME', 'Aucune partie en cours.'));
    const result = applyAction(this.currentGame, action);
    if (!result.ok) return result;
    this.currentGame = result.value;
    return ok(null);
  }

  /** Applique les actions automatiques du délai dépassé. Renvoie false s'il n'y avait rien à faire. */
  applyTimeout(): boolean {
    if (!this.currentGame) return false;
    const actions = timeoutActions(this.currentGame);
    for (const action of actions) this.act(action);
    return actions.length > 0;
  }

  /** `playerId` null : lancement automatique par le serveur. */
  nextRound(playerId: string | null, rng: Rng): RoomResult {
    if (playerId !== null && playerId !== this.hostId) return err(notHost());
    if (this.currentGame?.status !== 'roundOver') {
      return err(roomError('ROUND_IN_PROGRESS', 'La manche n’est pas terminée.'));
    }
    this.currentGame = startNextRound(this.currentGame, rng);
    return ok(null);
  }

  backToLobby(playerId: string): RoomResult {
    if (playerId !== this.hostId) return err(notHost());
    if (this.currentGame?.status !== 'gameOver') {
      return err(roomError('ROUND_IN_PROGRESS', 'La partie n’est pas terminée.'));
    }
    this.returnToLobby();
    return ok(null);
  }

  /** Arrêt par l'hôte : récapitulatif des manches terminées, ou retour direct au salon s'il n'y en a aucune. */
  endGame(playerId: string): RoomResult {
    if (playerId !== this.hostId) return err(notHost());
    if (!this.currentGame) return err(roomError('NO_GAME', 'Aucune partie en cours.'));
    if (this.currentGame.results.length === 0) this.returnToLobby();
    else this.currentGame = endGame(this.currentGame);
    return ok(null);
  }

  private returnToLobby(): void {
    this.currentGame = null;
    for (const player of this.roster.filter((p) => p.left)) this.leave(player.id);
  }

  view(meId: string): RoomView {
    return {
      code: this.code,
      meId,
      hostId: this.hostId ?? '',
      status: this.status,
      players: this.roster.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        connected: p.connected,
        isHost: p.id === this.hostId,
      })),
      settings: this.currentSettings,
      effectiveDeckCount: this.effectiveDeckCount(),
    };
  }

  tableView(
    meId: string,
    turnDeadline: number | null,
    nextRoundAt: number | null,
  ): TableView | null {
    if (!this.currentGame) return null;
    return { game: projectForPlayer(this.currentGame, meId), turnDeadline, nextRoundAt };
  }

  private effectiveDeckCount(): number | null {
    if (this.currentSettings.deckCount !== null) return this.currentSettings.deckCount;
    const count = this.roster.length;
    return count >= MIN_PLAYERS ? gameRulesFrom(this.currentSettings, count).deckCount : null;
  }

  private checkHostInLobby(playerId: string): RoomResult {
    if (playerId !== this.hostId) return err(notHost());
    if (this.currentGame) return err(roomError('GAME_IN_PROGRESS', 'La partie est déjà lancée.'));
    return ok(null);
  }
}

function notHost(): AckError {
  return roomError('NOT_HOST', 'Seul l’hôte peut faire cela.');
}
