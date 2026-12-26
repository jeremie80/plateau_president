import { describe, expect, it } from 'vitest';
import type { Rank } from '../src/cards';
import { confirmExchange, createExchangeRound, giveBackCards } from '../src/exchange';
import { NO_VARIANTS } from '../src/variants';
import { cards, unwrap } from './helpers';

const ranksOf = (
  round: { hands: Readonly<Record<string, readonly { rank: Rank }[]>> },
  id: string,
) => (round.hands[id] ?? []).map((c) => c.rank).sort((x, y) => x - y);

function setup() {
  return createExchangeRound({
    seats: ['tdc', 'p', 'vp', 'n', 'vtdc'],
    hands: {
      p: cards(3, 4, 5),
      vp: cards(6, 8, 9),
      n: cards(10, 11),
      vtdc: cards(2, 13, 12),
      tdc: cards(7, 14, 3),
    },
    previousRanking: ['p', 'vp', 'n', 'vtdc', 'tdc'],
    variants: NO_VARIANTS,
  });
}

function allReturned() {
  let round = setup();
  round = unwrap(giveBackCards(round, 'vp', [round.hands.vp![0]!.id]));
  return unwrap(
    giveBackCards(
      round,
      'p',
      round.hands.p!.slice(0, 2).map((c) => c.id),
    ),
  );
}

describe('échange de cartes', () => {
  it('prend automatiquement les 2 meilleures cartes du Trou du cul pour le Président', () => {
    const round = setup();
    expect(round.phase).toBe('exchange');
    expect(ranksOf(round, 'tdc')).toEqual([3]);
    expect(ranksOf(round, 'p')).toEqual([3, 4, 5, 7, 14]);
  });

  it('prend automatiquement la meilleure carte du Vice-Trou du cul pour le Vice-Président', () => {
    const round = setup();
    expect(ranksOf(round, 'vtdc')).toEqual([2, 12]);
    expect(ranksOf(round, 'vp')).toEqual([6, 8, 9, 13]);
  });

  it('ne touche pas aux Neutres', () => {
    expect(ranksOf(setup(), 'n')).toEqual([10, 11]);
  });

  it('attend que le Président et le Vice-Président rendent leurs cartes', () => {
    expect(setup().exchange?.pending).toEqual([
      { giverId: 'p', receiverId: 'tdc', count: 2 },
      { giverId: 'vp', receiverId: 'vtdc', count: 1 },
    ]);
  });

  it('garde une trace des transferts automatiques', () => {
    expect(setup().exchange?.transfers).toEqual([
      expect.objectContaining({ fromId: 'tdc', toId: 'p' }),
      expect.objectContaining({ fromId: 'vtdc', toId: 'vp' }),
    ]);
  });

  it('laisse le Président rendre 2 cartes de son choix', () => {
    let round = setup();
    const chosen = round.hands.p!.filter((c) => c.rank === 3 || c.rank === 4).map((c) => c.id);
    round = unwrap(giveBackCards(round, 'p', chosen));
    expect(ranksOf(round, 'tdc')).toEqual([3, 3, 4]);
    expect(round.exchange?.pending).toEqual([{ giverId: 'vp', receiverId: 'vtdc', count: 1 }]);
    expect(round.phase).toBe('exchange');
  });

  it('refuse un mauvais nombre de cartes, des cartes absentes, ou un joueur qui n’a rien à rendre', () => {
    const round = setup();
    const one = [round.hands.p![0]!.id];
    expect(giveBackCards(round, 'p', one)).toMatchObject({
      ok: false,
      error: { code: 'WRONG_EXCHANGE_COUNT' },
    });
    expect(giveBackCards(round, 'p', ['x', 'y'])).toMatchObject({
      ok: false,
      error: { code: 'CARDS_NOT_IN_HAND' },
    });
    expect(giveBackCards(round, 'n', [round.hands.n![0]!.id])).toMatchObject({
      ok: false,
      error: { code: 'NOT_EXCHANGING' },
    });
  });

  it('montre le résultat de l’échange avant de lancer la manche', () => {
    const round = allReturned();
    expect(round.phase).toBe('reveal');
    expect(round.exchange?.pending).toEqual([]);
    expect(round.exchange?.ready).toEqual([]);
  });

  it('lance la manche, Trou du cul en premier, quand tous les joueurs de l’échange sont prêts', () => {
    let round = allReturned();
    for (const id of ['p', 'vp', 'vtdc']) round = unwrap(confirmExchange(round, id));
    expect(round.phase).toBe('reveal');
    expect(round.exchange?.ready).toEqual(['p', 'vp', 'vtdc']);
    round = unwrap(confirmExchange(round, 'tdc'));
    expect(round.phase).toBe('playing');
    expect(round.turn).toBe('tdc');
  });

  it('ignore un second « prêt » du même joueur', () => {
    const once = unwrap(confirmExchange(allReturned(), 'p'));
    expect(unwrap(confirmExchange(once, 'p')).exchange?.ready).toEqual(['p']);
  });

  it('refuse « prêt » hors de la présentation de l’échange, ou d’un joueur non concerné', () => {
    expect(confirmExchange(setup(), 'p')).toMatchObject({
      ok: false,
      error: { code: 'WRONG_PHASE' },
    });
    expect(confirmExchange(allReturned(), 'n')).toMatchObject({
      ok: false,
      error: { code: 'NOT_EXCHANGING' },
    });
  });

  it('refuse un rendu une fois l’échange terminé', () => {
    const round = allReturned();
    expect(
      giveBackCards(
        round,
        'p',
        round.hands.p!.slice(0, 2).map((c) => c.id),
      ),
    ).toMatchObject({
      ok: false,
      error: { code: 'WRONG_PHASE' },
    });
  });
});
