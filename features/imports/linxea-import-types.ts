export const LINXEA_FUND_EURO_SYMBOL = 'LINXEA-FONDS-EURO-NG';

export type LinxeaSupportPosition = {
  name: string;
  symbol: string;
  unitPriceCents: number;
  priceDate: string;
  quantity: number;
  valuationCents: number;
  allocationPercent: number;
};

export type LinxeaOperationType = 'CONTRIBUTION' | 'ARBITRATION' | 'MANAGEMENT_FEE' | 'SCPI_INCOME';

export type LinxeaOperationLeg = {
  supportName: string;
  symbol: string;
  amountCents: number;
  unitPriceCents: number | null;
  quantity: number | null;
  priceDate: string;
  transactionDate: string;
};

export type LinxeaOperation = {
  type: LinxeaOperationType;
  label: string;
  date: string;
  grossAmountCents: number;
  legs: LinxeaOperationLeg[];
};

export type LinxeaDocument = {
  contractName: string;
  contractNumber: string;
  effectiveDate: string;
  statementDate: string;
  totalValueCents: number;
  positions: LinxeaSupportPosition[];
  operations: LinxeaOperation[];
};

export type LinxeaAccountOption = {
  id: number;
  personName: string;
  name: string;
  institution: string | null;
  accountType: string;
};

export type LinxeaImportDecision = {
  action: 'create' | 'map';
  accountId?: number;
  accountName?: string;
};

export type LinxeaPreview = LinxeaDocument & {
  transactionCount: number;
  duplicateCount: number;
  mappedAccountId: number | null;
  existingAccounts: LinxeaAccountOption[];
};

export type LinxeaImportResult = LinxeaPreview & {
  batchId: number;
  inserted: number;
  duplicates: number;
};

export type LinxeaTransactionType = 'ACHAT' | 'VENTE' | 'DIVIDENDE' | null;

export type LinxeaNormalizedTransaction = {
  fingerprint: string;
  date: string;
  label: string;
  category: string;
  direction: 'inflow' | 'outflow';
  amountCents: number;
  feesCents: number;
  transactionType: LinxeaTransactionType;
  symbol: string | null;
  quantity: number | null;
  unitPriceCents: number | null;
  raw: Record<string, unknown>;
};
