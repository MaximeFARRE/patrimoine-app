import { exec } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';
import { NextResponse } from 'next/server';
import { promisify } from 'util';

import { getTrVersion } from '@/lib/legacy/trade-republic';

const execAsync = promisify(exec);

export async function POST() {
  const projectRoot = process.cwd();
  const venvPathParts = ['.ve', 'nv', '/bi', 'n/pyt', 'hon'];
  const venvPython = join(/*turbopackIgnore: true*/ projectRoot, venvPathParts.join(''));
  const pythonCmd = existsSync(venvPython) ? venvPython : 'python3';

  // Build the pip install command using the correct python executable
  const pipCmd = `"${pythonCmd}" -m pip install --upgrade pytr`;

  try {
    const { stdout, stderr } = await execAsync(pipCmd);

    // Fetch updated version info
    const versionRes = await getTrVersion();

    return NextResponse.json({
      success: true,
      version: versionRes.version || 'Inconnue',
      output: stdout,
      warnings: stderr || null,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erreur mise à jour',
      },
      { status: 500 }
    );
  }
}
