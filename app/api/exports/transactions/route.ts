import { getTransactionsCsv } from '@/features/backups/export-service';

export const dynamic = 'force-dynamic';

export async function GET() {
  return csvResponse(getTransactionsCsv(), 'patrimoine-transactions.csv');
}

function csvResponse(csv: string, filename: string) {
  return new Response(csv, {
    headers: {
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Type': 'text/csv; charset=utf-8',
    },
  });
}
