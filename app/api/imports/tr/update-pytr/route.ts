import { execFile } from 'child_process';
import { NextResponse } from 'next/server';
import { promisify } from 'util';

import {
  getTradeRepublicPythonCommand,
  getTrVersion,
  redactTrMessage,
} from '@/lib/legacy/trade-republic';

const execFileAsync = promisify(execFile);

export async function POST() {
  const pythonCmd = getTradeRepublicPythonCommand();

  try {
    await execFileAsync(pythonCmd, ['-m', 'pip', 'install', '--upgrade', 'pytr'], {
      maxBuffer: 10 * 1024 * 1024,
    });

    // Fetch updated version info
    const versionRes = await getTrVersion();

    return NextResponse.json({
      success: true,
      version: versionRes.version || 'Inconnue',
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? redactTrMessage(error.message) : 'Erreur mise à jour';

    return NextResponse.json(
      {
        success: false,
        reason: 'pytr_missing',
        error: errorMessage,
      },
      { status: 500 }
    );
  }
}
