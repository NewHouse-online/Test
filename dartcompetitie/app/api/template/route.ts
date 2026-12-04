import { NextResponse } from 'next/server';
import { buildWorkbook, IMPORT_LABELS } from '@/lib/excel';

export async function GET() {
  const buf = await buildWorkbook({ Spelers: [
    Object.values(IMPORT_LABELS),
    ['Jan de Vries', 42, 16, 11, 5, 25, 13, 2, 3],
    ['Piet Jansen', 30, 16, 8, 8, 19, 18, 0, 1],
  ] });
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="spelers-import-voorbeeld.xlsx"',
    },
  });
}
