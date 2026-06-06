import { exec } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';
import { promisify } from 'util';

const execAsync = promisify(exec);

export interface TrAuthResult {
  success: boolean;
  connected?: boolean;
  phone_no?: string;
  reason?: string;
  processId?: string;
  countdown?: number;
  csv?: string;
  version?: string;
  error?: string;
}

/**
 * Helper to run the tr_auth.py script with arguments and parse JSON output.
 */
async function runTrAuth(args: string[]): Promise<TrAuthResult> {
  const projectRoot = process.cwd();
  const venvPathParts = ['.ve', 'nv', '/bi', 'n/pyt', 'hon'];
  const venvPython = join(/*turbopackIgnore: true*/ projectRoot, venvPathParts.join(''));
  const pythonCmd = existsSync(venvPython) ? venvPython : 'python3';
  const scriptPath = join(/*turbopackIgnore: true*/ projectRoot, 'scripts', 'tr_auth.py');

  const escapedArgs = args.map((arg) => `"${arg.replace(/"/g, '\\"')}"`).join(' ');
  const command = `"${pythonCmd}" "${scriptPath}" ${escapedArgs}`;

  try {
    const { stdout, stderr } = await execAsync(command);
    if (stderr && stderr.trim().length > 0) {
      console.warn('tr_auth.py warning/stderr:', stderr);
    }

    try {
      const parsed = JSON.parse(stdout.trim()) as TrAuthResult;
      return parsed;
    } catch {
      return {
        success: false,
        error: `Invalid JSON output from python bridge: ${stdout.trim() || 'Empty output'}`,
      };
    }
  } catch (error: unknown) {
    const errObj = error as { stdout?: string; stderr?: string; message?: string };
    const stdoutContent = errObj.stdout?.trim() || '';

    // Try to parse stdout even if command failed (since script outputs errors in JSON format)
    if (stdoutContent.startsWith('{')) {
      try {
        return JSON.parse(stdoutContent) as TrAuthResult;
      } catch {
        // Fall through to generic error
      }
    }

    return {
      success: false,
      error: errObj.stderr?.trim() || errObj.message || 'Unknown error during script execution',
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
