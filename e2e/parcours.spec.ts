import { expect, type Page, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

/** Le faux client choisit le résultat d'après le nom. Le contenu unique évite le doublon. */
async function upload(page: Page, prefix: string): Promise<string> {
  const id = randomUUID();
  const name = `${prefix}-${id.slice(0, 8)}.pdf`;
  await page.goto('/');
  await page.getByLabel('Fichiers à envoyer').setInputFiles({
    name,
    mimeType: 'application/pdf',
    buffer: Buffer.from(`%PDF-1.4\n% ${id}\n%%EOF\n`),
  });
  await expect(page.getByText(`${name} : reçu.`)).toBeVisible();
  return name;
}

test('un document cohérent est lu puis validé sans intervention', async ({ page }) => {
  const name = await upload(page, 'facture');
  const row = page.getByRole('row').filter({ hasText: name });

  await expect(row.getByText('Validé')).toBeVisible({ timeout: 15_000 });
  await row.getByRole('link', { name }).click();

  await expect(page.getByRole('heading', { name })).toBeVisible();
  await expect(page.getByText('Validé automatiquement')).toBeVisible();
  await expect(page.getByText('demo-simule')).toBeVisible();
});

test('un document lu se retrouve par son fournisseur, sur un téléphone aussi', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const name = await upload(page, 'facture');
  const card = page.getByRole('row').filter({ hasText: name });
  await expect(card.getByText('Validé')).toBeVisible({ timeout: 15_000 });
  await card.getByRole('link', { name }).click();

  await expect(page.getByRole('heading', { name: 'Paiement et période' })).toBeVisible();
  await expect(page.getByText('Net 30 jours')).toBeVisible();
  await page.getByRole('button', { name: 'Original' }).click();
  await expect(page.getByTitle(`Aperçu de ${name}`)).toBeVisible();

  await page.getByRole('link', { name: 'Fournisseurs' }).click();
  await expect(page.getByRole('heading', { name: 'Fournisseurs' })).toBeVisible();
  await page.getByRole('listitem').getByRole('link').first().click();
  await expect(page).toHaveURL(/\?q=/);
  await expect(page.getByLabel('Chercher un document')).not.toHaveValue('');
  await expect(page.getByRole('row').first()).toBeVisible();

  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(390);
});

test('un document incohérent est corrigé puis validé par une personne', async ({ page }) => {
  const name = await upload(page, 'incoherent');
  await expect(page.getByRole('row').filter({ hasText: name }).getByText('À vérifier')).toBeVisible(
    { timeout: 15_000 },
  );

  await page.getByRole('navigation').getByRole('link', { name: 'À vérifier' }).click();
  await expect(page.getByRole('heading', { name: 'À vérifier' })).toBeVisible();
  await page.getByRole('link', { name }).click();
  await expect(page.getByLabel('Total', { exact: true })).toHaveAccessibleDescription(
    /ne correspondent pas au total/,
  );
  await page.getByLabel('Ton nom').fill('Awa');

  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByRole('alert')).toContainText('restent incohérentes');

  const amount = async (label: RegExp) => Number(await page.getByLabel(label).inputValue());
  const total = (await amount(/^Sous-total/)) + (await amount(/^Taxes/));
  await page.getByLabel('Total', { exact: true }).fill(total.toFixed(2).replace('.', ','));
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page).toHaveURL(/\/revue$/);

  await page.getByRole('link', { name: 'Documents' }).click();
  await page.getByRole('link', { name }).click();
  await expect(page.getByText(/Validé par Awa/)).toBeVisible();
  await expect(page.getByText(/avec correction : total, par Awa/)).toBeVisible();
});
