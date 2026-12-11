import { expect, test, type Browser, type Page } from '@playwright/test';

/** Chaque joueur a son propre contexte : stockage séparé, comme des navigateurs différents. */
async function newPlayer(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  return context.newPage();
}

async function createRoom(page: Page, nickname: string): Promise<string> {
  await page.goto('/');
  await page.locator('#create-nickname').fill(nickname);
  await page.getByRole('button', { name: 'Créer un salon' }).click();
  const code = (await page.locator('.room-code').textContent())?.trim() ?? '';
  expect(code).toMatch(/^[A-Z2-9]{5}$/);
  return code;
}

async function joinByLink(page: Page, code: string, nickname: string): Promise<void> {
  await page.goto(`/r/${code}`);
  await expect(page.getByLabel('Code du salon')).toHaveValue(code);
  await page.locator('#join-nickname').fill(nickname);
  await page.getByRole('button', { name: 'Rejoindre' }).click();
  await expect(page.getByRole('list', { name: 'Joueurs' })).toContainText(nickname);
}

async function pageWhoseTurnItIs(pages: Page[]): Promise<Page | null> {
  for (const page of pages) {
    if (await page.getByText('À toi de jouer !').isVisible()) return page;
  }
  return null;
}

/** Signature visible de l'état de la table : change à chaque coup (main plus petite) ou passe (tour suivant). */
async function tableSignature(page: Page): Promise<string> {
  const handSize = await page.getByRole('group', { name: 'Ta main' }).getByRole('button').count();
  const turn = await page.locator('.turn-indicator, .game-end, .round-end').allTextContents();
  const history = await page.getByRole('list', { name: 'Derniers coups' }).allTextContents();
  return `${handSize}|${turn.join()}|${history.join()}`;
}

/** Stratégie minimale : l'ouvreur pose sa plus petite carte, les autres passent. */
async function playOneAction(page: Page): Promise<void> {
  const before = await tableSignature(page);
  const pass = page.getByRole('button', { name: 'Passer' });
  if (await pass.isEnabled()) {
    await pass.click();
  } else {
    await page.getByRole('group', { name: 'Ta main' }).getByRole('button').first().click();
    await page.getByRole('button', { name: 'Jouer (1)' }).click();
  }
  await expect.poll(() => tableSignature(page)).not.toBe(before);
}

test('quatre joueurs jouent une manche complète jusqu’à la fin de partie', async ({ browser }) => {
  const pages = await Promise.all([0, 1, 2, 3].map(() => newPlayer(browser)));
  const [host, ...guests] = pages as [Page, Page, Page, Page];
  const code = await createRoom(host, 'Ana');
  for (const [i, guest] of guests.entries())
    await joinByLink(guest, code, ['Bob', 'Cléo', 'Dan'][i]!);

  await expect(guests[0]!.getByRole('checkbox', { name: /Révolution/ })).toBeDisabled();
  const rounds = host.getByLabel('Nombre de manches');
  await rounds.fill('1');
  await rounds.blur();
  await expect(guests[2]!.getByLabel('Nombre de manches')).toHaveValue('1');
  // Sans délai, aucune action automatique ne vient perturber le scénario.
  await host.getByRole('checkbox', { name: 'Délai pour jouer' }).click();
  await expect(guests[1]!.getByRole('checkbox', { name: 'Délai pour jouer' })).not.toBeChecked();

  await host.getByRole('button', { name: 'Lancer la partie' }).click();
  for (const page of pages)
    await expect(page.getByRole('group', { name: 'Ta main' })).toBeVisible();

  const handSizes = await Promise.all(
    pages.map((p) => p.getByRole('group', { name: 'Ta main' }).getByRole('button').count()),
  );
  expect(handSizes.reduce((a, b) => a + b, 0)).toBe(52);

  for (let step = 0; step < 400; step += 1) {
    if (await host.getByRole('heading', { name: 'Fin de la partie' }).isVisible()) break;
    const current = await pageWhoseTurnItIs(pages);
    if (current) await playOneAction(current);
    else await host.waitForTimeout(50);
  }

  for (const page of pages) {
    await expect(page.getByRole('heading', { name: 'Fin de la partie' })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Récapitulatif des manches' })).toContainText(
      'Président',
    );
  }
  await host.getByRole('button', { name: 'Retour au salon' }).click();
  await expect(guests[0]!.getByRole('list', { name: 'Joueurs' })).toBeVisible();
});

test('un joueur qui recharge la page retrouve sa place et sa main', async ({ browser }) => {
  const pages = await Promise.all([0, 1, 2, 3].map(() => newPlayer(browser)));
  const [host, ...guests] = pages as [Page, Page, Page, Page];
  const code = await createRoom(host, 'Ana');
  for (const [i, guest] of guests.entries())
    await joinByLink(guest, code, ['Bob', 'Cléo', 'Dan'][i]!);
  await host.getByRole('button', { name: 'Lancer la partie' }).click();

  const bob = guests[0]!;
  const hand = bob.getByRole('group', { name: 'Ta main' });
  await expect(hand).toBeVisible();
  const before = await hand.getByRole('button').allTextContents();
  await bob.reload();
  await expect(hand).toBeVisible();
  expect(await hand.getByRole('button').allTextContents()).toEqual(before);
});

test('un pseudo déjà pris est refusé avec une explication', async ({ browser }) => {
  const [host, guest] = await Promise.all([newPlayer(browser), newPlayer(browser)]);
  const code = await createRoom(host, 'Ana');
  await guest.goto(`/r/${code}`);
  await guest.locator('#join-nickname').fill('ana');
  await guest.getByRole('button', { name: 'Rejoindre' }).click();
  await expect(guest.getByRole('alert')).toContainText('Ce pseudo est déjà pris');
});

test('un joueur parti reprend sa place et sa main depuis un autre navigateur avec son pseudo', async ({
  browser,
}) => {
  const pages = await Promise.all([0, 1, 2, 3].map(() => newPlayer(browser)));
  const [host, ...guests] = pages as [Page, Page, Page, Page];
  const code = await createRoom(host, 'Ana');
  for (const [i, guest] of guests.entries())
    await joinByLink(guest, code, ['Bob', 'Cléo', 'Dan'][i]!);
  await host.getByRole('button', { name: 'Lancer la partie' }).click();

  const bob = guests[0]!;
  const hand = bob.getByRole('group', { name: 'Ta main' });
  await expect(hand).toBeVisible();
  const before = await hand.getByRole('button').allTextContents();
  await bob.context().close();
  await expect(host.getByRole('list', { name: 'Joueurs autour de la table' })).toContainText(
    'déconnecté',
  );

  const elsewhere = await newPlayer(browser);
  await elsewhere.goto(`/r/${code}`);
  await elsewhere.locator('#join-nickname').fill('bob');
  await elsewhere.getByRole('button', { name: 'Rejoindre' }).click();
  const newHand = elsewhere.getByRole('group', { name: 'Ta main' });
  await expect(newHand).toBeVisible();
  expect(await newHand.getByRole('button').allTextContents()).toEqual(before);
  await expect(host.getByRole('list', { name: 'Joueurs autour de la table' })).not.toContainText(
    'déconnecté',
  );
});

test('le pseudo d’un joueur encore connecté ne permet pas de prendre sa place', async ({
  browser,
}) => {
  const pages = await Promise.all([0, 1, 2, 3].map(() => newPlayer(browser)));
  const [host, ...guests] = pages as [Page, Page, Page, Page];
  const code = await createRoom(host, 'Ana');
  for (const [i, guest] of guests.entries())
    await joinByLink(guest, code, ['Bob', 'Cléo', 'Dan'][i]!);
  await host.getByRole('button', { name: 'Lancer la partie' }).click();
  await expect(guests[0]!.getByRole('group', { name: 'Ta main' })).toBeVisible();

  const intruder = await newPlayer(browser);
  await intruder.goto(`/r/${code}`);
  await intruder.locator('#join-nickname').fill('Bob');
  await intruder.getByRole('button', { name: 'Rejoindre' }).click();
  await expect(intruder.getByRole('alert')).toContainText('Bob est déjà à la table');
});

test('l’hôte met fin à la partie après confirmation et tout le monde revient au salon', async ({
  browser,
}) => {
  const pages = await Promise.all([0, 1, 2, 3].map(() => newPlayer(browser)));
  const [host, ...guests] = pages as [Page, Page, Page, Page];
  const code = await createRoom(host, 'Ana');
  for (const [i, guest] of guests.entries())
    await joinByLink(guest, code, ['Bob', 'Cléo', 'Dan'][i]!);
  await host.getByRole('button', { name: 'Lancer la partie' }).click();
  await expect(guests[0]!.getByRole('group', { name: 'Ta main' })).toBeVisible();

  await expect(guests[0]!.getByRole('button', { name: 'Mettre fin à la partie' })).toHaveCount(0);
  await host.getByRole('button', { name: 'Mettre fin à la partie' }).click();
  await host.getByRole('button', { name: 'Confirmer l’arrêt' }).click();

  for (const page of pages) await expect(page.getByRole('list', { name: 'Joueurs' })).toBeVisible();
  await expect(host.getByRole('button', { name: 'Lancer la partie' })).toBeEnabled();
});
