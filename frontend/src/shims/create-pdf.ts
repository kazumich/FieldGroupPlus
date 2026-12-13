// @ablogcms/pdf/create-pdf の代わり。pdfjs-dist（約 530KB）を、PDF を扱うときに初めて読み込む
export default async function createPdf(...args: any[]) {
  const mod: any = await import('../../node_modules/@ablogcms/pdf/dist/create-pdf.mjs');
  return mod.default(...args);
}
