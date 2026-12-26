import type { Card } from '@president/engine';
import { PlayingCard } from './PlayingCard';

interface HandProps {
  readonly cards: readonly Card[];
  readonly isSelected: (id: string) => boolean;
  readonly onToggle: (id: string) => void;
  readonly receivedIds: readonly string[];
}

export function Hand({ cards, isSelected, onToggle, receivedIds }: HandProps) {
  return (
    <div className="hand" role="group" aria-label="Ta main">
      {cards.length === 0 && <p className="hand__empty">Tu n’as plus de cartes.</p>}
      {cards.map((card) => (
        <PlayingCard
          key={card.id}
          card={card}
          selected={isSelected(card.id)}
          onToggle={onToggle}
          received={receivedIds.includes(card.id)}
        />
      ))}
    </div>
  );
}
