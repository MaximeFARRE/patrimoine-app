import { execFile } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export type TrAuthReason =
  | 'credentials_required'
  | 'session_expired'
  | 'waf_required'
  | 'two_factor_failed'
  | 'pytr_missing'
  | 'sync_failed'
  | 'bridge_failed';

export type TrPortfolioSnapshot = {
  accounts: Array<{
    accountName: string;
    currency: string;
    cashCents: number;
    positions: Array<{
      rawIdentifier: string;
      name: string;
      quantity: number;
      latestPriceCents: number;
      priceCurrency: string;
      valuationCents: number;
      averageBuyInCents: number;
    }>;
  }>;
};

export interface TrAuthResult {
  success: boolean;
  connected?: boolean;
  phone_no?: string | null;
  reason?: TrAuthReason;
  processId?: string;
  countdown?: number;
  csv?: string;
  portfolio?: TrPortfolioSnapshot;
  version?: string;
  error?: string;
}

export function maskTrPhone(phone?: string | null): string | null {
  if (!phone) return null;

  const digits = phone.replace(/\D/g, '');
  if (digits.length <= 4) return '••••';

  return `${phone.trim().startsWith('+') ? '+' : ''}${digits.slice(0, 2)}••••${digits.slice(-4)}`;
}

export function redactTrMessage(message: string, sensitiveValues: string[] = []): string {
  let redacted = message;

  for (const value of sensitiveValues) {
    if (value.trim().length > 0) {
      redacted = redacted.split(value).join('[secret]');
    }
  }

  return redacted
    .replace(/aws-waf-token[=:]\s*[^,\s)]+/gi, 'aws-waf-token=[secret]')
    .replace(/(--pin\s+)([^\s]+)/gi, '$1[secret]')
    .replace(/(--code\s+)([^\s]+)/gi, '$1[secret]')
    .replace(/(--waf-token\s+)([^\s]+)/gi, '$1[secret]');
}

function inferTrReason(error?: string, fallback: TrAuthReason = 'bridge_failed'): TrAuthReason {
  const normalized = error?.toLowerCase() ?? '';

  if (
    normalized.includes('failed to import pytr') ||
    normalized.includes('no module named') ||
    normalized.includes('package not found')
  ) {
    return 'pytr_missing';
  }

  if (
    normalized.includes('waf') ||
    normalized.includes('cloudfront') ||
    normalized.includes('cloudflare')
  ) {
    return 'waf_required';
  }

  if (
    normalized.includes('2fa') ||
    normalized.includes('verification') ||
    normalized.includes('verify') ||
    normalized.includes('code')
  ) {
    return 'two_factor_failed';
  }

  if (
    normalized.includes('unauthorized') ||
    normalized.includes('session') ||
    normalized.includes('expired')
  ) {
    return 'session_expired';
  }

  if (normalized.includes('credential') || normalized.includes('login')) {
    return 'credentials_required';
  }

  if (normalized.includes('sync') || normalized.includes('timeline')) {
    return 'sync_failed';
  }

  return fallback;
}

function normalizeTrReason(
  reason: unknown,
  error?: string,
  success = false
): TrAuthReason | undefined {
  const knownReasons = new Set<TrAuthReason>([
    'credentials_required',
    'session_expired',
    'waf_required',
    'two_factor_failed',
    'pytr_missing',
    'sync_failed',
    'bridge_failed',
  ]);

  if (typeof reason === 'string' && knownReasons.has(reason as TrAuthReason)) {
    return reason as TrAuthReason;
  }

  if (typeof reason === 'string' && reason.length > 0) {
    return inferTrReason(reason, success ? 'credentials_required' : 'bridge_failed');
  }

  return success ? undefined : inferTrReason(error);
}

function sensitiveValuesFromArgs(args: string[]): string[] {
  const sensitiveFlags = new Set(['--phone', '--pin', '--waf-token', '--process-id', '--code']);

  return args.flatMap((arg, index) => (sensitiveFlags.has(args[index - 1]) ? [arg] : []));
}

function sanitizeTrResult(result: TrAuthResult, sensitiveValues: string[]): TrAuthResult {
  const error = result.error ? redactTrMessage(result.error, sensitiveValues) : undefined;

  return {
    ...result,
    phone_no: maskTrPhone(result.phone_no),
    reason: normalizeTrReason(result.reason, error, result.success),
    error,
  };
}

export function getTradeRepublicPythonCommand(): string {
  const projectRoot = process.cwd();
  const venvPathParts = ['.ve', 'nv', '/bi', 'n/pyt', 'hon'];
  const venvPython = join(/*turbopackIgnore: true*/ projectRoot, venvPathParts.join(''));

  return existsSync(venvPython) ? venvPython : 'python3';
}

/**
 * Helper to run the tr_auth.py script with arguments and parse JSON output.
 */
async function runTrAuth(args: string[]): Promise<TrAuthResult> {
  const projectRoot = process.cwd();
  const pythonCmd = getTradeRepublicPythonCommand();
  const scriptPath = join(/*turbopackIgnore: true*/ projectRoot, 'scripts', 'tr_auth.py');
  const sensitiveValues = sensitiveValuesFromArgs(args);

  try {
    const { stdout, stderr } = await execFileAsync(pythonCmd, [scriptPath, ...args], {
      maxBuffer: 20 * 1024 * 1024,
    });
    if (stderr && stderr.trim().length > 0) {
      console.warn('tr_auth.py warning/stderr:', redactTrMessage(stderr, sensitiveValues));
    }

    try {
      const parsed = JSON.parse(stdout.trim()) as TrAuthResult;
      return sanitizeTrResult(parsed, sensitiveValues);
    } catch {
      return {
        success: false,
        reason: 'bridge_failed',
        error: 'Réponse pytr illisible.',
      };
    }
  } catch (error: unknown) {
    const errObj = error as { stdout?: string; stderr?: string; message?: string };
    const stdoutContent = errObj.stdout?.trim() || '';

    // Try to parse stdout even if command failed (since script outputs errors in JSON format)
    if (stdoutContent.startsWith('{')) {
      try {
        return sanitizeTrResult(JSON.parse(stdoutContent) as TrAuthResult, sensitiveValues);
      } catch {
        // Fall through to generic error
      }
    }

    const safeError = redactTrMessage(
      errObj.stderr?.trim() || errObj.message || 'Unknown error during script execution',
      sensitiveValues
    );

    return {
      success: false,
      reason: inferTrReason(safeError),
      error: safeError || 'Erreur pytr.',
    };
  }
}

/**
 * Gets the current connection status to Trade Republic.
 */
export async function getTrStatus(): Promise<TrAuthResult> {
  return runTrAuth(['status']);
}

/**
 * Initiates the 2FA login process.
 */
export async function initiateTrLogin(
  phone: string,
  pin: string,
  wafToken?: string
): Promise<TrAuthResult> {
  const args = ['initiate', '--phone', phone, '--pin', pin];
  if (wafToken) {
    args.push('--waf-token', wafToken);
  }
  return runTrAuth(args);
}

/**
 * Completes the 2FA login process using the received SMS/notification code.
 */
export async function completeTrLogin(
  phone: string,
  pin: string,
  processId: string,
  code: string
): Promise<TrAuthResult> {
  return runTrAuth([
    'complete',
    '--phone',
    phone,
    '--pin',
    pin,
    '--process-id',
    processId,
    '--code',
    code,
  ]);
}

/**
 * Syncs and downloads transaction CSV from the Trade Republic account.
 */
export async function syncTrData(): Promise<TrAuthResult> {
  return runTrAuth(['sync']);
}

/**
 * Resets local Trade Republic credentials and session cookies.
 */
export async function resetTrCredentials(): Promise<TrAuthResult> {
  return runTrAuth(['reset']);
}

/**
 * Gets the currently installed version of pytr.
 */
export async function getTrVersion(): Promise<TrAuthResult> {
  return runTrAuth(['version']);
}
