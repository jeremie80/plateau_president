import {
  MAX_DECKS,
  MAX_ROUNDS,
  MAX_TURN_SECONDS,
  MIN_TURN_SECONDS,
  DEFAULT_TURN_SECONDS,
  settingsSchema,
  type GameSettings,
} from '@president/protocol';
import type { Variants } from '@president/engine';
import { useState } from 'react';
import { variantLabel } from '../presentation/format';
import { ErrorMessage } from './ErrorMessage';

const VARIANT_HELP: Record<keyof Variants, string> = {
  revolution:
    'Un carré inverse l’ordre des cartes jusqu’au carré suivant. Le 2 devient la plus forte.',
  forbiddenFinish:
    'Finir avec la carte la plus forte du moment (7, ou 2 en révolution) classe Trou du cul.',
  squareCutsAll: 'Un carré se pose sur n’importe quelle combinaison et termine le pli.',
  runs: 'On peut poser une suite d’au moins 3 valeurs, recouverte par une suite plus forte.',
};

interface SettingsPanelProps {
  readonly settings: GameSettings;
  readonly effectiveDeckCount: number | null;
  readonly editable: boolean;
  readonly onChange: (settings: GameSettings) => void;
}

/**
 * Champ numérique validé à la sortie du champ, pour ne pas envoyer chaque frappe.
 * Le parent le remonte (`key`) quand la valeur change côté serveur, ce qui réinitialise le brouillon.
 */
function NumberField(props: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  onCommit: (value: number) => void;
  onInvalid: (message: string) => void;
}) {
  const [draft, setDraft] = useState(String(props.value));
  const commit = () => {
    const value = Number(draft);
    if (!Number.isInteger(value) || value < props.min || value > props.max) {
      props.onInvalid(`${props.label} : entre ${props.min} et ${props.max}.`);
      setDraft(String(props.value));
      return;
    }
    if (value !== props.value) props.onCommit(value);
  };
  return (
    <div className="field">
      <label htmlFor={props.id}>{props.label}</label>
      <input
        id={props.id}
        type="number"
        inputMode="numeric"
        min={props.min}
        max={props.max}
        value={draft}
        disabled={props.disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
    </div>
  );
}

export function SettingsPanel({
  settings,
  effectiveDeckCount,
  editable,
  onChange,
}: SettingsPanelProps) {
  const [error, setError] = useState<string | null>(null);
  const disabled = !editable;

  const update = (patch: Partial<GameSettings>) => {
    const next = { ...settings, ...patch };
    const parsed = settingsSchema.safeParse(next);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Paramètres invalides.');
      return;
    }
    setError(null);
    onChange(parsed.data);
  };

  const autoLabel =
    effectiveDeckCount === null
      ? 'Automatique'
      : `Automatique (${effectiveDeckCount} jeu${effectiveDeckCount > 1 ? 'x' : ''})`;

  return (
    <section className="panel settings" aria-labelledby="settings-title">
      <h2 id="settings-title">Paramètres</h2>
      <ErrorMessage message={error} />
      <NumberField
        key={`rounds-${settings.rounds}`}
        id="rounds"
        label="Nombre de manches"
        value={settings.rounds}
        min={1}
        max={MAX_ROUNDS}
        disabled={disabled}
        onCommit={(rounds) => update({ rounds })}
        onInvalid={setError}
      />
      <div className="field">
        <label htmlFor="decks">Nombre de jeux</label>
        <select
          id="decks"
          value={settings.deckCount ?? ''}
          disabled={disabled}
          onChange={(e) =>
            update({ deckCount: e.target.value === '' ? null : Number(e.target.value) })
          }
        >
          <option value="">{autoLabel}</option>
          {Array.from({ length: MAX_DECKS }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n} jeu{n > 1 ? 'x' : ''} ({n * 52} cartes)
            </option>
          ))}
        </select>
      </div>
      <div className="field field--inline">
        <input
          id="timer"
          type="checkbox"
          checked={settings.turnSeconds !== null}
          disabled={disabled}
          onChange={(e) => update({ turnSeconds: e.target.checked ? DEFAULT_TURN_SECONDS : null })}
        />
        <label htmlFor="timer">Délai pour jouer</label>
      </div>
      {settings.turnSeconds !== null && (
        <NumberField
          key={`seconds-${settings.turnSeconds}`}
          id="turn-seconds"
          label="Secondes par tour"
          value={settings.turnSeconds}
          min={MIN_TURN_SECONDS}
          max={MAX_TURN_SECONDS}
          disabled={disabled}
          onCommit={(turnSeconds) => update({ turnSeconds })}
          onInvalid={setError}
        />
      )}
      <fieldset className="variants">
        <legend>Variantes</legend>
        {(Object.keys(VARIANT_HELP) as (keyof Variants)[]).map((key) => (
          <div key={key} className="variant">
            <input
              id={`variant-${key}`}
              type="checkbox"
              checked={settings.variants[key]}
              disabled={disabled}
              onChange={(e) =>
                update({ variants: { ...settings.variants, [key]: e.target.checked } })
              }
            />
            <label htmlFor={`variant-${key}`}>
              <strong>{variantLabel(key)}</strong>
              <span className="variant__help">{VARIANT_HELP[key]}</span>
            </label>
          </div>
        ))}
      </fieldset>
    </section>
  );
}
