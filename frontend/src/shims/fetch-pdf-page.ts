// @ablogcms/pdf/fetch-pdf-page の代わり。pdfjs-dist（約 530KB）を、PDF を扱うときに初めて読み込む
export async function fetchPdfPage(...args: any[]) {
  const mod: any = await import('../../node_modules/@ablogcms/pdf/dist/fetch-pdf-page.mjs');
  return mod.fetchPdfPage(...args);
}
