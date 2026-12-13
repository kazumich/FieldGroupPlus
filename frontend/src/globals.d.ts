// 本体（a-blog cms の管理画面）が用意するグローバル。必要なところだけ型を書く
declare const ACMS: any;
declare const $: any;

declare module '*/@ablogcms/pdf/dist/create-pdf.mjs' {
  const createPdf: (...args: any[]) => Promise<any>;
  export default createPdf;
}
declare module '*/@ablogcms/pdf/dist/fetch-pdf-page.mjs' {
  const fetchPdfPage: (...args: any[]) => Promise<any>;
  export default fetchPdfPage;
}
