'use server';

import { revalidatePath } from 'next/cache';
import { getDb } from '../../lib/db/client';

// Action to create a new asset
export async function createAssetAction(formData: FormData) {
  const symbol = (formData.get('symbol') as string)?.trim().toUpperCase();
  const name = (formData.get('name') as string)?.trim();
  const assetType = (formData.get('assetType') as string)?.trim();
  const currency = (formData.get('currency') as string)?.trim().toUpperCase();

  if (!symbol || !name || !assetType || !currency) {
    throw new Error("Tous les champs de l'actif sont obligatoires.");
  }

  const db = getDb();
  db.prepare(
    `
    INSERT INTO assets (symbol, name, asset_type, currency)
    VALUES (?, ?, ?, ?)
    `
  ).run(symbol, name, assetType, currency);

  revalidatePath('/portefeuille');
}

// Action to create a portfolio transaction (Achat, Vente, Dividende)
export async function createPortfolioTransactionAction(formData: FormData) {
  const accountId = Number(formData.get('accountId'));
  const bookedAt = (formData.get('bookedAt') as string)?.trim();
  const label = (formData.get('label') as string)?.trim();
  const transactionType = formData.get('transactionType') as 'ACHAT' | 'VENTE' | 'DIVIDENDE';
  const assetId = Number(formData.get('assetId'));
  const quantity = Number(formData.get('quantity') || 0);

  // Prices & fees are in asset currency (entered as floats)
  const unitPrice = Number(formData.get('unitPrice') || 0);
  const fees = Number(formData.get('fees') || 0);

  // Cash impact is in account currency (EUR)
  const amount = Number(formData.get('amount') || 0);

  if (!accountId || !bookedAt || !label || !transactionType || !assetId) {
    throw new Error("Compte, date, libellé, type d'opération et actif sont obligatoires.");
  }

  if (transactionType !== 'DIVIDENDE' && quantity <= 0) {
    throw new Error('La quantité doit être supérieure à 0 pour un achat ou une vente.');
  }

  if (amount < 0) {
    throw new Error('Le montant de trésorerie net ne peut pas être négatif.');
  }

  const db = getDb();

  // Get person_id from account
  const account = db.prepare('SELECT person_id FROM accounts WHERE id = ?').get(accountId) as
    | { person_id: number }
    | undefined;
  if (!account) {
    throw new Error('Compte introuvable.');
  }

  // Set standard categories & directions
  let category = 'Epargne';
  let direction: 'inflow' | 'outflow' = 'outflow';

  if (transactionType === 'ACHAT') {
    category = 'Epargne';
    direction = 'outflow';
  } else if (transactionType === 'VENTE') {
    category = 'Flux financiers';
    direction = 'inflow';
  } else if (transactionType === 'DIVIDENDE') {
    category = 'Revenus passifs';
    direction = 'inflow';
  }

  const amountCents = Math.round(amount * 100);
  const unitPriceCents = Math.round(unitPrice * 100);
  const feesCents = Math.round(fees * 100);

  db.prepare(
    `
    INSERT INTO transactions (
      account_id, person_id, booked_at, label, category, direction, 
      amount_cents, transaction_type, asset_id, quantity, unit_price_cents, fees_cents, source
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual')
    `
  ).run(
    accountId,
    account.person_id,
    bookedAt,
    label,
    category,
    direction,
    amountCents,
    transactionType,
    assetId,
    transactionType === 'DIVIDENDE' ? null : quantity,
    transactionType === 'DIVIDENDE' ? null : unitPriceCents,
    feesCents
  );

  revalidatePath('/portefeuille');
  revalidatePath('/transactions');
  revalidatePath('/comptes');
  revalidatePath('/');
}

// Action to delete a portfolio transaction
export async function deletePortfolioTransactionAction(transactionId: number) {
  const db = getDb();
  db.prepare('DELETE FROM transactions WHERE id = ?').run(transactionId);

  revalidatePath('/portefeuille');
  revalidatePath('/transactions');
  revalidatePath('/comptes');
  revalidatePath('/');
}

// Action to add an asset price
export async function createPriceAction(formData: FormData) {
  const assetId = Number(formData.get('assetId'));
  const date = (formData.get('date') as string)?.trim();
  const price = Number(formData.get('price') || 0);

  if (!assetId || !date || price <= 0) {
    throw new Error("L'actif, la date et un prix supérieur à 0 sont obligatoires.");
  }

  const db = getDb();

  // Get asset currency
  const asset = db.prepare('SELECT currency FROM assets WHERE id = ?').get(assetId) as
    | { currency: string }
    | undefined;
  if (!asset) {
    throw new Error('Actif introuvable.');
  }

  const priceCents = Math.round(price * 100);

  db.prepare(
    `
    INSERT INTO prices (asset_id, date, price_cents, currency, source)
    VALUES (?, ?, ?, ?, 'manual')
    ON CONFLICT(asset_id, date) DO UPDATE SET price_cents = excluded.price_cents
    `
  ).run(assetId, date, priceCents, asset.currency);

  revalidatePath('/portefeuille');
}

// Action to add an FX rate
export async function createFxRateAction(formData: FormData) {
  const baseCcy = (formData.get('baseCcy') as string)?.trim().toUpperCase();
  const quoteCcy = (formData.get('quoteCcy') as string)?.trim().toUpperCase();
  const asof = (formData.get('asof') as string)?.trim();
  const rate = Number(formData.get('rate') || 0);

  if (!baseCcy || !quoteCcy || !asof || rate <= 0) {
    throw new Error(
      'Les devises source/cible, la date et un taux supérieur à 0 sont obligatoires.'
    );
  }

  const db = getDb();
  db.prepare(
    `
    INSERT INTO fx_rates (base_ccy, quote_ccy, asof, rate)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(base_ccy, quote_ccy, asof) DO UPDATE SET rate = excluded.rate
    `
  ).run(baseCcy, quoteCcy, asof, rate);

  revalidatePath('/portefeuille');
}
