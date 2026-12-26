import { rankLabel, type Card, type Suit } from '@president/engine';
import { cardFace, isRedSuit, suitSymbol } from '../presentation/format';

const SUIT_NAMES: Record<Suit, string> = {
  hearts: 'cœur',
  diamonds: 'carreau',
  clubs: 'trèfle',
  spades: 'pique',
};

export const cardName = (card: Card): string =>
  `${rankLabel(card.rank)} de ${SUIT_NAMES[card.suit]}`;

interface PlayingCardProps {
  readonly card: Card;
  readonly selected?: boolean;
  readonly onToggle?: (id: string) => void;
  readonly disabled?: boolean;
  readonly small?: boolean;
  /** Carte reçue lors de l'échange. */
  readonly received?: boolean;
}

export function PlayingCard({
  card,
  selected = false,
  onToggle,
  disabled = false,
  small = false,
  received = false,
}: PlayingCardProps) {
  const className = [
    'card',
    isRedSuit(card.suit) ? 'card--red' : 'card--black',
    small ? 'card--small' : '',
    selected ? 'card--selected' : '',
    received ? 'card--received' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const face = (
    <>
      <span className="card__rank">{cardFace(card)}</span>
      <span className="card__suit" aria-hidden="true">
        {suitSymbol(card.suit)}
      </span>
    </>
  );
  if (!onToggle) {
    return (
      <span className={className} role="img" aria-label={cardName(card)}>
        {face}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={className}
      aria-label={received ? `${cardName(card)} (reçue)` : cardName(card)}
      aria-pressed={selected}
      disabled={disabled}
      onClick={() => onToggle(card.id)}
    >
      {face}
    </button>
  );
}

export function CardRow({ cards, label }: { cards: readonly Card[]; label: string }) {
  return (
    <span className="card-row" aria-label={label}>
      {cards.map((card) => (
        <PlayingCard key={card.id} card={card} small />
      ))}
    </span>
  );
}
