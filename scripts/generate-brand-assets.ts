import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { chromium } from '@playwright/test';
import { cosignMarkLayers } from '../vendor/cosign-ui/src/cosignMarkGeometry';

// Reuse the canonical Cosign geometry; never redraw the brand mark.
const paths = cosignMarkLayers.flat().map(d => `<path d="${d}"/>`).join('');
const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 249 249" fill="#2563eb">${paths}</svg>`;
const icon = (maskable = false) => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" rx="${maskable ? 0 : 104}" fill="#ffffff"/><g transform="translate(${maskable ? 102 : 64} ${maskable ? 102 : 64}) scale(${maskable ? 308 / 249 : 384 / 249})" fill="#2563eb">${paths}</g></svg>`;
await mkdir('public/icons', { recursive: true });
await writeFile('public/favicon.svg', icon());
await writeFile('public/cosign-mark.svg', mark);
for (const [name, size, maskable] of [
  ['favicon-16.png', 16, false], ['favicon-32.png', 32, false],
  ['apple-touch-icon.png', 180, false], ['icons/icon-192.png', 192, false],
  ['icons/icon-512.png', 512, false], ['icons/maskable-512.png', 512, true],
] as const) await sharp(Buffer.from(icon(maskable))).resize(size, size).png().toFile(`public/${name}`);
const sizes = [16, 32, 48];
const pngs = await Promise.all(sizes.map(size => sharp(Buffer.from(icon())).resize(size, size).png().toBuffer()));
const header = Buffer.alloc(6 + sizes.length * 16);
header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
pngs.forEach((png, i) => {
  const entry = 6 + i * 16;
  header[entry] = sizes[i]; header[entry + 1] = sizes[i];
  header.writeUInt16LE(1, entry + 4); header.writeUInt16LE(32, entry + 6);
  header.writeUInt32LE(png.length, entry + 8); header.writeUInt32LE(offset, entry + 12);
  offset += png.length;
});
await writeFile('public/favicon.ico', Buffer.concat([header, ...pngs]));
const regular = (await readFile('public/fonts/Geist-Regular.ttf')).toString('base64');
const semibold = (await readFile('public/fonts/Geist-SemiBold.ttf')).toString('base64');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.setContent(`<style>
    @font-face{font-family:Geist;src:url(data:font/ttf;base64,${regular});font-weight:400}
    @font-face{font-family:Geist;src:url(data:font/ttf;base64,${semibold});font-weight:600}
    *{box-sizing:border-box}body{margin:0;background:#fafafa;color:#171717;font-family:Geist}
    main{height:630px;padding:64px 72px;position:relative;overflow:hidden}
    header{display:flex;align-items:center;gap:16px;font-size:25px;font-weight:600}header svg{width:44px;height:44px}
    h1{font-size:76px;line-height:1.06;letter-spacing:-4px;font-weight:600;margin:76px 0 22px;position:relative;z-index:1}
    p{font-size:26px;line-height:1.5;color:#737373;margin:0;position:relative;z-index:1}
    footer{position:absolute;bottom:52px;font-size:16px;color:#525252}
    .art{position:absolute;width:410px;height:410px;right:-80px;top:154px;opacity:.12}
  </style><main><header>${mark}<span>Cosign Bridge</span></header><h1>Your people.<br>Your conversations.</h1><p>A focused workspace for your Signal community.</p><footer>Chat &nbsp; / &nbsp; Search &nbsp; / &nbsp; Stay in the loop</footer><div class="art">${mark}</div></main>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'public/og-image.png' });
} finally { await browser.close(); }
console.log('Generated Cosign Bridge icons and 1200 × 630 social preview.');
