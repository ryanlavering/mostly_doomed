import fs from 'node:fs'; import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
const data = new Uint8Array(fs.readFileSync(process.argv[2])); const doc = await getDocument({ data, useSystemFonts: true }).promise;
let out = '';
for (let p = 1; p <= doc.numPages; p++) { const pg = await doc.getPage(p), tc = await pg.getTextContent(); let line = '', y = null; for (const it of tc.items) { const ny = Math.round(it.transform[5]); if (y !== null && Math.abs(ny - y) > 2) { out += line.trim() + '\n'; line = ''; } y = ny; line += it.str + (it.hasEOL ? '\n' : ' '); } out += line.trim() + `\n=====PAGE ${p}=====\n`; }
fs.writeFileSync(process.argv[3], out); console.log(doc.numPages, 'pages');
