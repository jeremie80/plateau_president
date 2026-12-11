import { nicknameSchema, roomCodeSchema } from '@president/protocol';
import { useState, type FormEvent } from 'react';
import { ErrorMessage } from '../components/ErrorMessage';
import { useAction } from '../hooks/useAction';
import { useGame } from '../state/GameContext';

function codeFromPath(): string {
  return /^\/r\/([A-Za-z0-9]+)/.exec(window.location.pathname)?.[1]?.toUpperCase() ?? '';
}

function firstIssue(result: {
  success: boolean;
  error?: { issues: { message: string }[] };
}): string | null {
  return result.success ? null : (result.error?.issues[0]?.message ?? 'Saisie invalide.');
}

export function HomePage() {
  const { client } = useGame();
  const [createNickname, setCreateNickname] = useState('');
  const [code, setCode] = useState(codeFromPath);
  const lastKnown = client.lastKnownSession();
  const returningHere = lastKnown !== null && lastKnown.session.code === codeFromPath();
  const [joinNickname, setJoinNickname] = useState(returningHere ? lastKnown.nickname : '');
  const { error, setError, pending, run } = useAction();

  const create = (event: FormEvent) => {
    event.preventDefault();
    const issue = firstIssue(nicknameSchema.safeParse(createNickname));
    if (issue) return setError(issue);
    void run(() => client.createRoom(createNickname.trim()));
  };

  const join = (event: FormEvent) => {
    event.preventDefault();
    const issue =
      firstIssue(roomCodeSchema.safeParse(code)) ??
      firstIssue(nicknameSchema.safeParse(joinNickname));
    if (issue) return setError(issue);
    void run(() => client.joinRoom(code.trim().toUpperCase(), joinNickname.trim()));
  };

  return (
    <main className="home">
      <header className="home__header">
        <h1>Président</h1>
        <p>Le jeu de cartes entre amis, en ligne. De 4 à 15 joueurs, sans inscription.</p>
      </header>
      <ErrorMessage message={error} />
      {returningHere ? (
        <section className="panel panel--highlight">
          <p>Tu jouais dans ce salon en tant que {lastKnown.nickname}.</p>
          <button
            type="button"
            className="button button--primary"
            disabled={pending}
            onClick={() => void run(() => client.resumeLast())}
          >
            Reprendre ma place
          </button>
        </section>
      ) : (
        lastKnown && (
          <button
            type="button"
            className="button button--ghost"
            onClick={() => void run(() => client.resumeLast())}
          >
            Reprendre ma partie ({lastKnown.session.code}, {lastKnown.nickname})
          </button>
        )
      )}
      <div className="home__forms">
        <form className="panel" onSubmit={join}>
          <h2>Rejoindre un salon</h2>
          <label htmlFor="join-code">Code du salon</label>
          <input
            id="join-code"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={5}
            placeholder="ABCDE"
          />
          <label htmlFor="join-nickname">Ton pseudo</label>
          <input
            id="join-nickname"
            value={joinNickname}
            onChange={(e) => setJoinNickname(e.target.value)}
            maxLength={20}
          />
          <button type="submit" className="button" disabled={pending}>
            Rejoindre
          </button>
          <p className="hint">
            Tu as quitté une partie ? Rejoins avec le même pseudo pour reprendre ta place.
          </p>
        </form>
        <form className="panel" onSubmit={create}>
          <h2>Nouveau salon</h2>
          <label htmlFor="create-nickname">Ton pseudo</label>
          <input
            id="create-nickname"
            value={createNickname}
            onChange={(e) => setCreateNickname(e.target.value)}
            maxLength={20}
          />
          <button type="submit" className="button" disabled={pending}>
            Créer un salon
          </button>
        </form>
      </div>
    </main>
  );
}
