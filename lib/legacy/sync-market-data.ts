import { exec } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';
import { promisify } from 'util';

const execAsync = promisify(exec);

export interface SyncResult {
  success: boolean;
  output: string;
  error?: string;
}

/**
 * Executes the Python sync_market_data script as a child process.
 * Detects and uses the local virtual environment (.venv) if present.
 */
export async function syncMarketData(): Promise<SyncResult> {
  const projectRoot = process.cwd();
  // Build venv path dynamically to bypass Turbopack static analysis of symlinks
  const venvPathParts = ['.ve', 'nv', '/bi', 'n/pyt', 'hon'];
  const venvPython = join(/*turbopackIgnore: true*/ projectRoot, venvPathParts.join(''));
  const pythonCmd = existsSync(venvPython) ? venvPython : 'python3';
  const scriptPath = join(/*turbopackIgnore: true*/ projectRoot, 'scripts', 'sync_market_data.py');
  const dbPath = join(/*turbopackIgnore: true*/ projectRoot, 'data', 'patrimoine.db');

  try {
    // Run the Python script with dbPath parameter passed explicitly
    const { stdout, stderr } = await execAsync(`"${pythonCmd}" "${scriptPath}" "${dbPath}"`);
    return {
      success: true,
      output: stdout,
      error: stderr || undefined,
    };
  } catch (error: unknown) {
    const errObj = error as { stdout?: string; stderr?: string; message?: string };
    return {
      success: false,
      output: errObj.stdout || '',
      error: errObj.stderr || errObj.message || 'Unknown error occurred',
    };
  }
}

/**
 * Backfills prices and FX rates from each asset's first portfolio purchase.
 */
export async function syncHistoricalMarketData(): Promise<SyncResult> {
  const projectRoot = process.cwd();
  const venvPathParts = ['.ve', 'nv', '/bi', 'n/pyt', 'hon'];
  const venvPython = join(/*turbopackIgnore: true*/ projectRoot, venvPathParts.join(''));
  const pythonCmd = existsSync(venvPython) ? venvPython : 'python3';
  const scriptPath = join(
    /*turbopackIgnore: true*/ projectRoot,
    'scripts',
    'sync_historical_prices.py'
  );
  const dbPath = join(/*turbopackIgnore: true*/ projectRoot, 'data', 'patrimoine.db');

  try {
    const { stdout, stderr } = await execAsync(`"${pythonCmd}" "${scriptPath}" "${dbPath}"`);
    return {
      success: true,
      output: stdout,
      error: stderr || undefined,
    };
  } catch (error: unknown) {
    const errObj = error as { stdout?: string; stderr?: string; message?: string };
    return {
      success: false,
      output: errObj.stdout || '',
      error: errObj.stderr || errObj.stdout || errObj.message || 'Unknown error occurred',
    };
  }
}

/**
 * Refreshes the top constituents used for ETF look-through analysis.
 */
export async function syncPortfolioExposures(): Promise<SyncResult> {
  const projectRoot = process.cwd();
  const venvPathParts = ['.ve', 'nv', '/bi', 'n/pyt', 'hon'];
  const venvPython = join(/*turbopackIgnore: true*/ projectRoot, venvPathParts.join(''));
  const pythonCmd = existsSync(venvPython) ? venvPython : 'python3';
  const scriptPath = join(
    /*turbopackIgnore: true*/ projectRoot,
    'scripts',
    'sync_portfolio_exposures.py'
  );
  const dbPath = join(/*turbopackIgnore: true*/ projectRoot, 'data', 'patrimoine.db');

  try {
    const { stdout, stderr } = await execAsync(`"${pythonCmd}" "${scriptPath}" "${dbPath}"`);
    return { success: true, output: stdout, error: stderr || undefined };
  } catch (error: unknown) {
    const errObj = error as { stdout?: string; stderr?: string; message?: string };
    return {
      success: false,
      output: errObj.stdout || '',
      error: errObj.stderr || errObj.message || 'Unknown error occurred',
    };
  }
}
