export type SankeyGroup =
  | 'Revenus'
  | 'Logement'
  | 'Vie quotidienne'
  | 'Transport'
  | 'Abonnements'
  | 'Loisirs'
  | 'Santé'
  | 'Dette & banque'
  | 'Investissements / Épargne'
  | 'Autres';

export type CategoryResolution = {
  category: string;
  sankeyGroup: SankeyGroup;
  excludeFromCashflow: boolean;
};

export type SourceCategoryMapping = {
  sourceCategory: string;
  sourceParentCategory: string;
  targetCategory: string;
  sourceCategoryId?: string | null;
};

const CATEGORY_TO_SANKEY_GROUP = new Map<string, SankeyGroup>([
  ['Salaire', 'Revenus'],
  ['Revenus récurrents', 'Revenus'],
  ['Revenus financiers', 'Revenus'],
  ['Revenus passifs', 'Revenus'],
  ['Aides & allocations', 'Revenus'],
  ['Autres revenus', 'Revenus'],
  ['Loyer', 'Logement'],
  ['Charges logement', 'Logement'],
  ['Assurance & entretien logement', 'Logement'],
  ['Courses', 'Vie quotidienne'],
  ['Restaurants', 'Vie quotidienne'],
  ['Achats personnels', 'Vie quotidienne'],
  ['Dépenses courantes', 'Vie quotidienne'],
  ['Télécoms & Internet', 'Abonnements'],
  ['Loisirs numériques', 'Abonnements'],
  ['Transport quotidien', 'Transport'],
  ['Transport', 'Transport'],
  ['Véhicule', 'Transport'],
  ['Voyages', 'Transport'],
  ['Voyages (transport)', 'Transport'],
  ['Loisirs & sorties', 'Loisirs'],
  ['Voyages & vacances', 'Loisirs'],
  ['Soins', 'Santé'],
  ['Complémentaire santé', 'Santé'],
  ['Scolarité', 'Autres'],
  ['Enfants', 'Autres'],
  ['Impôts & charges', 'Dette & banque'],
  ['Remboursement crédit', 'Dette & banque'],
  ['Frais bancaires', 'Dette & banque'],
  ['Flux financiers', 'Investissements / Épargne'],
  ['Epargne', 'Investissements / Épargne'],
  ['Épargne', 'Investissements / Épargne'],
  ['Investissements', 'Investissements / Épargne'],
]);

const EXCLUDED_CATEGORIES = new Set(['Epargne', 'Épargne', 'Flux financiers', 'Investissements']);

export function resolveCategoryDetails(
  parentCategory: string,
  category: string,
  mappings: ReadonlyArray<SourceCategoryMapping> = [],
  sourceCategoryId?: string | null
): CategoryResolution {
  const explicitMapping = mappings.find((mapping) => {
    if (sourceCategoryId && mapping.sourceCategoryId === sourceCategoryId) {
      return true;
    }

    return mapping.sourceCategory === category && mapping.sourceParentCategory === parentCategory;
  });
  const resolvedCategory =
    explicitMapping?.targetCategory ?? resolveAutomaticCategory(parentCategory, category);

  return {
    category: resolvedCategory,
    sankeyGroup: CATEGORY_TO_SANKEY_GROUP.get(resolvedCategory) ?? 'Autres',
    excludeFromCashflow: EXCLUDED_CATEGORIES.has(resolvedCategory),
  };
}

export function resolveAutomaticCategory(parentCategory: string, category: string): string {
  const parent = normalizeCategoryName(parentCategory);
  const child = normalizeCategoryName(category);

  if (['Économies', 'Epargne', 'Épargne', 'Virements internes', 'Virements'].includes(child)) {
    return child === 'Epargne' || child === 'Épargne' ? 'Epargne' : 'Flux financiers';
  }

  if (child === 'Emprunt') {
    return 'Flux financiers';
  }

  if (parent === "Entrées d'argent") {
    if (child === 'Salaires') {
      return 'Salaire';
    }
    if (['Retraite', 'Loyers reçus'].includes(child)) {
      return 'Revenus récurrents';
    }
    if (child === 'Intérêts') {
      return 'Revenus financiers';
    }
    if (child === 'Allocations et pensions') {
      return 'Aides & allocations';
    }
    return 'Autres revenus';
  }

  if (parent === 'Logement') {
    if (child === 'Loyer') {
      return 'Loyer';
    }
    if (['Eau', 'Gaz', 'Électricité', 'Electricité', 'Charges diverses'].includes(child)) {
      return 'Charges logement';
    }
    return 'Assurance & entretien logement';
  }

  if (parent === 'Alimentation et restau.') {
    if (['Restaurants', 'Sortie au restaurant', 'Fast foods', 'Café'].includes(child)) {
      return 'Restaurants';
    }
    return 'Courses';
  }

  if (parent === 'Achats et shopping') {
    return 'Achats personnels';
  }

  if (parent === 'Abonnements') {
    if (['Internet', 'Téléphonie fixe', 'Téléphonie mobile'].includes(child)) {
      return 'Télécoms & Internet';
    }
    return 'Loisirs numériques';
  }

  if (parent === 'Auto et transports') {
    if (['Carburant', 'Transports en commun'].includes(child)) {
      return 'Transport quotidien';
    }
    if (['Assurance véhicule', 'Entretien véhicule', 'Stationnement', 'Péage'].includes(child)) {
      return 'Véhicule';
    }
    if (["Billets d'avion", 'Billets de train', 'Location de véhicule'].includes(child)) {
      return 'Voyages';
    }
    return 'Transport quotidien';
  }

  if (parent === 'Loisirs et sorties') {
    if (['Voyages / vacances', 'Hôtels', "Sports d'hiver"].includes(child)) {
      return 'Voyages & vacances';
    }
    return 'Loisirs & sorties';
  }

  if (parent === 'Santé') {
    return child === 'Mutuelle' ? 'Complémentaire santé' : 'Soins';
  }

  if (parent === 'Scolarité et enfants') {
    return ['École', 'Ecole', 'Fournitures scolaires', 'Logement étudiant'].includes(child)
      ? 'Scolarité'
      : 'Enfants';
  }

  if (parent === 'Impôts et taxes') {
    return 'Impôts & charges';
  }

  if (parent === 'Banque') {
    if (child === 'Remboursement emprunt') {
      return 'Remboursement crédit';
    }
    if (['Frais bancaires', 'Services Bancaires', 'Banque - Autres'].includes(child)) {
      return 'Frais bancaires';
    }
    if (child === 'Epargne' || child === 'Épargne') {
      return 'Epargne';
    }
    return 'Frais bancaires';
  }

  if (parent === 'Retraits, chèques et virements') {
    return 'Flux financiers';
  }

  if (parent === 'Dépenses pro') {
    return 'Dépenses courantes';
  }

  if (parent === 'Divers') {
    return 'Dépenses courantes';
  }

  return parent || child || 'Non classe';
}

export function getSankeyGroup(category: string | null): SankeyGroup {
  return CATEGORY_TO_SANKEY_GROUP.get(category ?? '') ?? 'Autres';
}

function normalizeCategoryName(value: string): string {
  const normalized = value
    .trim()
    .replace(/&/g, 'et')
    .replace(/\bChq\./g, 'chèques')
    .replace(/\bVir\./g, 'virements')
    .replace(/\s+/g, ' ');

  const lower = normalized.toLowerCase();
  const parentAliases = new Map<string, string>([
    ['alimentation et restau.', 'Alimentation et restau.'],
    ['auto et transports', 'Auto et transports'],
    ['retraits, chèques et virements', 'Retraits, chèques et virements'],
    ['loisirs et sorties', 'Loisirs et sorties'],
    ['scolarité et enfants', 'Scolarité et enfants'],
    ['impôts et taxes', 'Impôts et taxes'],
    ["entrées d'argent", "Entrées d'argent"],
    ['achats et shopping', 'Achats et shopping'],
  ]);

  return parentAliases.get(lower) ?? normalized;
}
