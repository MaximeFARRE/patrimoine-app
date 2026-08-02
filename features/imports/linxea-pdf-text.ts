import PDFParser, { type Output } from 'pdf2json';

export type PdfTextCell = {
  x: number;
  text: string;
};

export type PdfTextLine = {
  y: number;
  cells: PdfTextCell[];
  text: string;
};

export async function extractPdfTextLines(buffer: Buffer): Promise<PdfTextLine[][]> {
  const data = await parsePdf(buffer);

  return data.Pages.map((page) => {
    const lines = new Map<number, PdfTextCell[]>();

    for (const item of page.Texts) {
      const text = item.R.map((run) => decodePdfText(run.T))
        .join('')
        .trim();
      if (!text) {
        continue;
      }

      const y = Math.round(item.y * 1_000) / 1_000;
      const cells = lines.get(y) ?? [];
      cells.push({ x: item.x, text });
      lines.set(y, cells);
    }

    return [...lines.entries()]
      .map(([y, cells]) => {
        const sortedCells = cells.sort((a, b) => a.x - b.x);
        return {
          y,
          cells: sortedCells,
          text: sortedCells.map((cell) => cell.text).join(' '),
        };
      })
      .sort((a, b) => a.y - b.y);
  });
}

function parsePdf(buffer: Buffer): Promise<Output> {
  return new Promise((resolve, reject) => {
    const parser = new PDFParser();

    parser.on('pdfParser_dataError', (error) => {
      parser.destroy();
      reject(error instanceof Error ? error : error.parserError);
    });
    parser.on('pdfParser_dataReady', (data) => {
      parser.destroy();
      resolve(data);
    });
    parser.parseBuffer(buffer);
  });
}

function decodePdfText(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
