import { useState } from 'react';

/** Bouton d'arrêt réservé à l'hôte, avec confirmation dans la page (aucune fenêtre du navigateur). */
export function EndGameControl({
  onConfirm,
  pending,
}: {
  onConfirm: () => void;
  pending: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button
        type="button"
        className="button button--ghost button--small"
        onClick={() => setConfirming(true)}
      >
        Mettre fin à la partie
      </button>
    );
  }
  return (
    <div className="end-game" role="group" aria-label="Confirmer l’arrêt de la partie">
      <span>Arrêter la partie pour tout le monde ?</span>
      <button
        type="button"
        className="button button--danger button--small"
        disabled={pending}
        onClick={() => {
          setConfirming(false);
          onConfirm();
        }}
      >
        Confirmer l’arrêt
      </button>
      <button type="button" className="button button--small" onClick={() => setConfirming(false)}>
        Annuler
      </button>
    </div>
  );
}
