// React は本体のもの（ACMS.Library.*）を使い、それ以外は同梱する。
// ESM で分割して出力し、大きい部品（heic-to・mime-types・pdfjs-dist）は使うときに初めて読み込む。
// 使い方: node build.mjs <出力フォルダ>   （ANALYZE=1 で最初に読み込む量の内訳を表示）
//        LICENSES=<ファイル> で、同梱したパッケージのライセンス表記をそのファイルに書き出す
import { build } from 'esbuild';
import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const outdir = process.argv[2] ?? 'dist';
// チャンクの名前は中身で変わるので、古いチャンクが残らないように出力先を空にしてから書き出す
await rm(outdir, { recursive: true, force: true });

const globals = {
  react: 'ACMS.Library.React',
  'react-dom': 'ACMS.Library.ReactDom',
  'react-dom/client': 'ACMS.Library.ReactDomClient',
  'react/jsx-runtime': 'ACMS.Library.ReactJsxRuntime',
};

const shims = {
  '@ablogcms/pdf/create-pdf': fileURLToPath(new URL('./src/shims/create-pdf.ts', import.meta.url)),
  '@ablogcms/pdf/fetch-pdf-page': fileURLToPath(new URL('./src/shims/fetch-pdf-page.ts', import.meta.url)),
};

const acmsGlobals = {
  name: 'acms-globals',
  setup(b) {
    b.onResolve({ filter: /^(react|react-dom|react-dom\/client|react\/jsx-runtime)$/ }, (args) => ({
      path: args.path,
      namespace: 'acms-global',
    }));
    b.onLoad({ filter: /.*/, namespace: 'acms-global' }, (args) => ({
      contents: `module.exports = ${globals[args.path]};`,
      loader: 'js',
    }));
    // mime-types（@ablogcms/resize-image が使う）が Node の path.extname を読むため、ブラウザ用の代用品を渡す
    b.onResolve({ filter: /^path$/ }, () => ({ path: 'path', namespace: 'path-shim' }));
    b.onLoad({ filter: /.*/, namespace: 'path-shim' }, () => ({
      contents:
        "exports.extname = (p) => { const m = /(\\.[^./\\\\]*)$/.exec(String(p).split(/[?#]/)[0]); return m ? m[1] : ''; };",
      loader: 'js',
    }));
    // @ablogcms/pdf は pdfjs-dist を普通に import しているので、呼ばれたときに読み込む代わりの関数に差し替える
    b.onResolve({ filter: /^@ablogcms\/pdf\/(create-pdf|fetch-pdf-page)$/ }, (args) => ({ path: shims[args.path] }));
  },
};

const result = await build({
  entryPoints: { index: 'src/index.ts' },
  bundle: true,
  format: 'esm',
  splitting: true,
  platform: 'browser',
  jsx: 'automatic',
  minify: true,
  target: 'es2020',
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.css': 'empty' },
  plugins: [acmsGlobals],
  outdir,
  chunkNames: 'chunk-[hash]',
  metafile: true,
  logLevel: 'info',
});

if (process.env.ANALYZE) {
  // 最初に読み込むファイル（index.js と、そこから静的に import されるもの）の合計
  const outputs = result.metafile.outputs;
  const entry = Object.keys(outputs).find((f) => f.endsWith('/index.js'));
  const initial = new Set();
  const walk = (f) => {
    if (initial.has(f)) return;
    initial.add(f);
    for (const imp of outputs[f].imports) if (imp.kind === 'import-statement') walk(imp.path);
  };
  walk(entry);
  const total = [...initial].reduce((n, f) => n + outputs[f].bytes, 0);
  console.log(`最初に読み込む量: ${(total / 1024).toFixed(0)} KB（${initial.size} ファイル）`);
  for (const [f, o] of Object.entries(outputs)) {
    if (f.endsWith('.map')) continue;
    const top = Object.entries(o.inputs).sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput)[0]?.[0] ?? '';
    const pkg = top.match(/node_modules\/((@[^/]+\/)?[^/]+)/)?.[1] ?? 'src';
    console.log(`${initial.has(f) ? '最初  ' : 'あとで'} ${(o.bytes / 1024).toFixed(0).padStart(6)} KB  ${f.split('/').pop()}  (${pkg})`);
  }
}

if (process.env.LICENSES) {
  // 出力ファイルごとに、中に入っている npm パッケージを集める
  const packages = new Map();
  for (const [f, o] of Object.entries(result.metafile.outputs)) {
    for (const input of Object.keys(o.inputs)) {
      const m = input.match(/^(.*node_modules\/((@[^/]+\/)?[^/]+))\//);
      if (!m) continue;
      const entry = packages.get(m[1]) ?? { files: new Set() };
      entry.files.add(f.split('/').pop());
      packages.set(m[1], entry);
    }
  }
  const rows = [];
  const texts = [];
  for (const dir of [...packages.keys()].sort()) {
    const pkg = JSON.parse(await readFile(`${dir}/package.json`, 'utf8'));
    let repo = pkg.repository?.url ?? pkg.repository ?? pkg.homepage ?? '';
    repo = repo.replace(/^git\+/, '').replace(/^git:\/\//, 'https://').replace(/\.git$/, '');
    if (/^[\w-]+\/[\w.-]+$/.test(repo)) repo = `https://github.com/${repo}`;
    repo = repo.replace(/^github:/, 'https://github.com/').replace(/^git@github\.com:/, 'https://github.com/');
    if (repo.includes('bitbucket.org:appleple')) repo = `https://www.npmjs.com/package/${pkg.name}`;
    const license = typeof pkg.license === 'object' ? pkg.license.type : pkg.license;
    const files = [...packages.get(dir).files].join(', ');
    rows.push(`| ${pkg.name} | ${pkg.version} | ${license} | ${repo} | ${files} |`);
    const licenseFiles = (await readdir(dir)).filter((f) => /^licen[cs]e/i.test(f)).sort();
    const body = licenseFiles.length
      ? (await Promise.all(licenseFiles.map((f) => readFile(`${dir}/${f}`, 'utf8')))).join('\n\n').trim()
      : `(${license}. The package does not ship a license file.)`;
    texts.push(`### ${pkg.name}@${pkg.version}\n\n\`\`\`text\n${body}\n\`\`\``);
  }
  const doc = `# Third-party licenses

このファイルは \`frontend/build.mjs\` が自動で作ります（\`npm run licenses\`）。手で直さないでください。

\`assets/\` には、下の npm パッケージを esbuild でまとめたものが入っています。
React と react-dom は同梱していません（a-blog cms 本体の \`ACMS.Library\` のものを使います）。

## heic-to（LGPL-3.0）について

- HEIC 画像を変換する [heic-to](https://github.com/hoppergee/heic-to)（libheif を使用）は、LGPL-3.0 のライブラリです。
- 手を加えずに、別のファイル（下の表の「入っているファイル」）として同梱し、HEIC 画像を扱うときだけ読み込みます。
- ソースは https://github.com/hoppergee/heic-to と https://www.npmjs.com/package/heic-to から入手できます。
- 差し替えるときは \`frontend/\` で heic-to のバージョンを変えて \`npm run build\` します。
- ライセンスの全文は [licenses/LGPL-3.0.txt](licenses/LGPL-3.0.txt) と [licenses/GPL-3.0.txt](licenses/GPL-3.0.txt) にあります。

## 同梱しているパッケージ

| パッケージ | バージョン | ライセンス | 入手先 | 入っているファイル |
|---|---|---|---|---|
${rows.join('\n')}

## ライセンス文

${texts.join('\n\n')}
`;
  await writeFile(process.env.LICENSES, doc);
  console.log(`ライセンス表記を書き出しました: ${process.env.LICENSES}（${rows.length} パッケージ）`);
}
