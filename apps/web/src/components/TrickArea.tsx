import type { PlayerView } from '@president/engine';
import { combinationText, orNothingText } from '../presentation/format';
import { PlayingCard } from './PlayingCard';

interface TrickAreaProps {
  readonly trick: PlayerView['trick'];
  readonly nameOf: (id: string) => string;
  readonly myTurn: boolean;
}

export function TrickArea({ trick, nameOf, myTurn }: TrickAreaProps) {
  return (
    <section className="trick" aria-label="Pli en cours">
      {trick.orNothingRank !== null && (
        <p className="or-nothing">{orNothingText(trick.orNothingRank)}</p>
      )}
      {trick.current && trick.lastPlayerId ? (
        <>
          <div className="trick__cards">
            {trick.cards.map((card) => (
              <PlayingCard key={card.id} card={card} />
            ))}
          </div>
          <p className="trick__caption">
            {nameOf(trick.lastPlayerId)} a posé {combinationText(trick.current)}
          </p>
        </>
      ) : (
        <p className="trick__empty">
          {myTurn
            ? 'Nouveau pli : pose la combinaison de ton choix.'
            : 'Nouveau pli : en attente de l’ouverture.'}
        </p>
      )}
    </section>
  );
}
