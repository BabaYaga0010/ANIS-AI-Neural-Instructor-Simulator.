import { test, expect } from '@playwright/test'

const BASE = 'http://127.0.0.1:5173'
const ts = Date.now()
const user = {
  fullName: 'Khadija Ziani',
  username: `kz.${ts}`,
  email: `khadija.z.${ts}@supmti.ac.ma`,
  password: 'Khadija2026!',
}

test('modules add / edit / delete + professor inline edit + support de cours upload/delete/download', async ({ page }) => {
  const errors = []
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('pageerror', e => errors.push(e.message))

  // --- landing → signup (if no profile yet) → login → onboarding → overview ---
  await page.goto(BASE)
  if (await page.getByRole('button', { name: /Se connecter/ }).isVisible()) {
    await page.getByRole('button', { name: /Se connecter/ }).first().click()
  } else {
    await page.getByRole('button', { name: /Commencer/ }).first().click()
    await page.getByLabel('Nom complet').fill(user.fullName)
    await page.getByLabel('Nom d’utilisateur').fill(user.username)
    await page.getByLabel('Email').fill(user.email)
    await page.getByLabel('Mot de passe').fill(user.password)
    await page.getByRole('button', { name: /Créer mon profil/ }).click()
    await page.waitForURL('**/login', { timeout: 10000 })
  }
  await expect(page.getByRole('heading', { name: /Bon retour/ })).toBeVisible()
  await page.getByLabel('Nom d’utilisateur').fill(user.username)
  await page.getByLabel('Mot de passe').fill(user.password)
  await page.getByRole('button', { name: /Se connecter/ }).click()
  if (await page.getByRole('alert').isVisible()) {
    await page.getByRole('button', { name: /Créer votre profil/ }).click()
    await expect(page.getByRole('heading', { name: /Créer votre profil/ })).toBeVisible()
    await page.getByLabel('Nom complet').fill(user.fullName)
    await page.getByLabel('Nom d’utilisateur').fill(user.username)
    await page.getByLabel('Email').fill(user.email)
    await page.getByLabel('Mot de passe').fill(user.password)
    await page.getByRole('button', { name: /Créer mon profil/ }).click()
    await expect(page.getByRole('heading', { name: /Bon retour/ })).toBeVisible()
    await page.getByLabel('Nom d’utilisateur').fill(user.username)
    await page.getByLabel('Mot de passe').fill(user.password)
    await page.getByRole('button', { name: /Se connecter/ }).click()
  }
  if (await page.getByRole('heading', { name: /Vos études/ }).isVisible()) {
    await page.getByRole('button', { name: /S6/ }).first().click()
    await page.getByRole('button', { name: /Informatique/ }).click()
    await page.getByRole('button', { name: /Réseaux/ }).first().click()
    await page.getByRole('button', { name: /Obtenir mon diplôme/ }).click()
    await page.getByRole('button', { name: /Continuer/ }).nth(1).click()
    await page.getByRole('button', { name: /Entrer dans Virtual Teacher/ }).click()
  }
  await expect(page.getByRole('heading', { name: /Overview/ })).toBeVisible()

  // --- modules list ---
  await page.getByRole('button', { name: /Modules/ }).click()
  await expect(page.getByRole('heading', { name: /Modules/ })).toBeVisible()
  await page.getByRole('button', { name: /Ajouter un module/ }).click()

  // --- add module modal ---
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByLabel('Code *').fill('TC404')
  await page.getByLabel('Nom *').fill('Administration des réseaux')
  await page.getByLabel('Professeur').fill('Pr. Amine Berrada')
  await page.getByLabel('Semestre').fill('S6')
  await page.getByRole('button', { name: /Ajouter le module/ }).click()
  await expect(page.getByText('Module TC404 ajouté')).toBeVisible()
  await page.screenshot({ path: 'tests/e2e/screenshots/01-module-added.png', fullPage: true })
  await page.getByRole('button', { name: /Ouvrir le module TC404 — Administration des réseaux/ }).click()

  // --- module detail: professor inline edit ---
  await expect(page.getByText('Pr. Amine Berrada')).toBeVisible()
  await page.getByRole('button', { name: /Modifier le professeur/ }).click()
  await page.getByLabel('Nom du professeur').fill('Pr. Amine Berrada (modifié)')
  await page.getByRole('button', { name: /Valider/ }).click()
  await expect(page.getByText('Professeur mis à jour')).toBeVisible()
  await expect(page.getByText('Pr. Amine Berrada (modifié)')).toBeVisible()
  await page.screenshot({ path: 'tests/e2e/screenshots/02-professor-edited.png', fullPage: true })

  // --- support de cours section ---
  await expect(page.getByRole('heading', { name: /Support de cours/ })).toBeVisible()
  await page.getByLabel('Déposer un support de cours').setInputFiles({ name: 'support.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 fake') })
  await expect(page.getByText(/support déposé/)).toBeVisible()
  await expect(page.getByText('support.pdf')).toBeVisible()

  // download + delete
  await page.getByRole('button', { name: /Télécharger/ }).first().click()
  await page.getByRole('button', { name: /Supprimer/ }).last().click()
  await page.getByRole('dialog').getByRole('button', { name: /Supprimer/ }).click()
  await expect(page.getByText('Support supprimé')).toBeVisible()
  await expect(page.getByText('Aucun support de cours')).toBeVisible()

  // --- delete module ---
  await page.getByRole('button', { name: /Tous les modules/ }).click()
  await page.getByRole('button', { name: /Supprimer/ }).last().click()
  await page.getByRole('dialog').getByRole('button', { name: /Supprimer/ }).click()
  await expect(page.getByText('Module TC404 supprimé')).toBeVisible()
  await page.getByRole('button', { name: /Tous les modules/ }).click()
  await expect(page.locator('text=TC404')).not.toBeVisible()

  // --- quality gate: no console errors, no empty src images ---
  const imgs = await page.locator('img[src=""], img:not([src])').count()
  expect(imgs).toBe(0)
  const hard = errors.filter(e => !e.includes('favicon') && !e.includes('extension'))
  expect(hard).toEqual([])
})
