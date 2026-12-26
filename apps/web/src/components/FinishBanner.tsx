import type { FinishAnnouncement } from '../hooks/useFinishAnnouncements';
import { titleLabel } from '../presentation/format';

interface FinishBannerProps {
  readonly announcement: FinishAnnouncement | null;
  readonly nameOf: (id: string) => string;
}

export function FinishBanner({ announcement, nameOf }: FinishBannerProps) {
  // La zone live existe en permanence : les lecteurs d'écran ignorent souvent une zone
  // insérée en même temps que son contenu.
  return (
    <div role="status">
      {announcement && (
        // La clé relance l'animation à chaque nouvelle annonce.
        <div key={announcement.key} className="finish-banner">
          <span className="finish-banner__name">{nameOf(announcement.playerId)}</span>{' '}
          <FinishOutcome announcement={announcement} />
        </div>
      )}
    </div>
  );
}

function FinishOutcome({
  announcement: { penalized, title },
}: {
  announcement: FinishAnnouncement;
}) {
  if (penalized) return <>termine… pénalisé !</>;
  if (!title) return <>n’a plus de cartes !</>;
  return (
    <>
      termine : <span className={`title title--${title}`}>{titleLabel(title)}</span> !
    </>
  );
}
