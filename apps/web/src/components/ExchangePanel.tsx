import type { ExchangeView } from '@president/engine';
import { Countdown } from './Countdown';
import { CardRow } from './PlayingCard';

interface ExchangePanelProps {
  readonly exchange: ExchangeView;
  readonly meId: string;
  readonly nameOf: (id: string) => string;
  readonly selectedCount: number;
  readonly pending: boolean;
  /** Échange terminé : chacun regarde ce qu'il a donné et reçu avant le premier pli. */
  readonly revealing: boolean;
  readonly revealDeadline: number | null;
  readonly onGive: () => void;
  readonly onReady: () => void;
}

export function ExchangePanel(props: ExchangePanelProps) {
  const { exchange, meId, nameOf, revealing, revealDeadline } = props;
  return (
    <section className="panel exchange" aria-labelledby="exchange-title">
      <h2 id="exchange-title">Échange de cartes</h2>
      {exchange.myTransfers.map((transfer, index) => {
        const received = transfer.toId === meId;
        const other = nameOf(received ? transfer.fromId : transfer.toId);
        return (
          <p key={index} className="exchange__transfer">
            {received ? `${other} t’a donné : ` : `Tu as donné à ${other} : `}
            <CardRow cards={transfer.cards} label={received ? 'Cartes reçues' : 'Cartes données'} />
          </p>
        );
      })}
      {revealing ? <RevealStep {...props} /> : <ReturnStep {...props} />}
      {revealing && revealDeadline !== null && (
        <Countdown deadline={revealDeadline} label="La manche commence dans" />
      )}
    </section>
  );
}

function ReturnStep({
  exchange,
  meId,
  nameOf,
  selectedCount,
  pending,
  onGive,
}: ExchangePanelProps) {
  const waitingFor = exchange.waitingFor.filter((id) => id !== meId);
  return (
    <>
      {exchange.mustGive !== null ? (
        <>
          <p>
            Choisis dans ta main{' '}
            {exchange.mustGive === 1 ? 'la carte' : `les ${exchange.mustGive} cartes`} à rendre (
            {selectedCount}/{exchange.mustGive}).
          </p>
          <button
            type="button"
            className="button button--primary"
            disabled={pending || selectedCount !== exchange.mustGive}
            onClick={onGive}
          >
            Rendre ces cartes
          </button>
        </>
      ) : (
        waitingFor.length > 0 && (
          <p className="hint">En attente de {waitingFor.map(nameOf).join(' et ')}…</p>
        )
      )}
      {exchange.myTransfers.length === 0 && exchange.mustGive === null && (
        <p className="hint">Tu es Neutre : tu n’échanges rien.</p>
      )}
    </>
  );
}

function RevealStep({ exchange, pending, onReady }: ExchangePanelProps) {
  if (!exchange.mustConfirm) {
    // Annoncé : le bouton « Prêt » disparaît après le clic, il faut dire ce qui se passe.
    return (
      <p className="hint" role="status">
        Échange terminé : la manche va commencer.
      </p>
    );
  }
  return (
    <button type="button" className="button button--primary" disabled={pending} onClick={onReady}>
      Prêt
    </button>
  );
}
