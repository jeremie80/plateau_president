import type { RoomView, TableView } from '@president/protocol';
import { Countdown } from '../components/Countdown';
import { EndGameControl } from '../components/EndGameControl';
import { ErrorMessage } from '../components/ErrorMessage';
import { ExchangePanel } from '../components/ExchangePanel';
import { FinishBanner } from '../components/FinishBanner';
import { GameEndPanel } from '../components/GameEndPanel';
import { Hand } from '../components/Hand';
import { HistoryList } from '../components/HistoryList';
import { RoundEndPanel } from '../components/RoundEndPanel';
import { Seats } from '../components/Seats';
import { TrickArea } from '../components/TrickArea';
import { useAction } from '../hooks/useAction';
import { useCardSelection } from '../hooks/useCardSelection';
import { useFinishAnnouncements } from '../hooks/useFinishAnnouncements';
import { useTrickClosing } from '../hooks/useTrickClosing';
import { activeVariantLabels } from '../presentation/format';
import { useGame, useNicknames } from '../state/GameContext';

export function TablePage({ table, room }: { table: TableView; room: RoomView }) {
  const { client } = useGame();
  const nameOf = useNicknames();
  const { game, turnDeadline, nextRoundAt } = table;
  const { error, pending, run } = useAction();
  const selection = useCardSelection(game.hand, `${game.roundNumber}-${game.phase}`);
  const isHost = room.meId === room.hostId;
  const turnSeat = game.seats.find((s) => s.isTurn);
  const myTurn = turnSeat?.id === game.me && game.phase === 'playing';
  const connected = (id: string) => room.players.find((p) => p.id === id)?.connected ?? false;
  const lastResult = game.results.at(-1);
  const announcement = useFinishAnnouncements(game);
  const trickClosing = useTrickClosing(game.history);

  return (
    <main className="table-page">
      <header className="table-header">
        <div>
          <p className="eyebrow">
            Salon {room.code} · Manche {game.roundNumber}/{game.totalRounds}
          </p>
          <ul className="badges" aria-label="Variantes actives">
            {activeVariantLabels(game.variants).map((label) => (
              <li key={label} className="badge">
                {label}
              </li>
            ))}
          </ul>
        </div>
        {game.revolution && (
          <p className="revolution">Révolution en cours : le 2 est la plus forte !</p>
        )}
        {isHost && game.status !== 'gameOver' && (
          <EndGameControl pending={pending} onConfirm={() => void run(() => client.endGame())} />
        )}
      </header>

      <Seats
        seats={game.seats}
        meId={game.me}
        nameOf={nameOf}
        connected={connected}
        lastPlayerId={game.trick.lastPlayerId}
        justFinishedId={announcement?.playerId ?? null}
      />

      <FinishBanner announcement={announcement} nameOf={nameOf} />

      <div className="table-layout">
        <div className="felt">
          {game.status === 'gameOver' ? (
            <GameEndPanel
              results={game.results}
              endedEarly={game.endedEarly}
              nameOf={nameOf}
              isHost={isHost}
              onBackToLobby={() => void run(() => client.backToLobby())}
            />
          ) : game.status === 'roundOver' && lastResult ? (
            <RoundEndPanel
              result={lastResult}
              nameOf={nameOf}
              isHost={isHost}
              nextRoundAt={nextRoundAt}
              onNext={() => void run(() => client.nextRound())}
            />
          ) : (game.phase === 'exchange' || game.phase === 'reveal') && game.exchange ? (
            <ExchangePanel
              exchange={game.exchange}
              meId={game.me}
              nameOf={nameOf}
              selectedCount={selection.selectedIds.length}
              pending={pending}
              revealing={game.phase === 'reveal'}
              revealDeadline={turnDeadline}
              onGive={() => void run(() => client.giveBack(selection.selectedIds))}
              onReady={() => void run(() => client.ready())}
            />
          ) : (
            <>
              <p className="turn-indicator">
                {myTurn ? 'À toi de jouer !' : turnSeat ? `Au tour de ${nameOf(turnSeat.id)}` : ''}
                {turnDeadline !== null && <Countdown deadline={turnDeadline} />}
              </p>
              <TrickArea
                trick={game.trick}
                nameOf={nameOf}
                myTurn={myTurn}
                closing={trickClosing}
              />
            </>
          )}
          {game.phase === 'exchange' &&
            turnDeadline !== null &&
            game.exchange?.mustGive != null && (
              <Countdown deadline={turnDeadline} label="Temps restant :" />
            )}
        </div>
        <HistoryList history={game.history} nameOf={nameOf} />
      </div>

      <section className="my-area">
        <ErrorMessage message={error} />
        <Hand
          cards={game.hand}
          isSelected={selection.isSelected}
          onToggle={selection.toggle}
          receivedIds={game.receivedCardIds}
        />
        {game.phase === 'playing' && game.status === 'inRound' && (
          <div className="actions">
            <button
              type="button"
              className="button button--primary"
              disabled={!myTurn || pending || selection.selectedIds.length === 0}
              onClick={() => void run(() => client.play(selection.selectedIds))}
            >
              {selection.selectedIds.length > 0
                ? `Jouer (${selection.selectedIds.length})`
                : 'Jouer'}
            </button>
            <button
              type="button"
              className="button"
              disabled={!myTurn || pending || game.trick.current === null}
              onClick={() => void run(() => client.pass())}
            >
              Passer
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
