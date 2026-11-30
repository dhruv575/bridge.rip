// Run after exporting mobile/preview/entry.ts to .tools/native-preview.
import {chromium,expect} from '@playwright/test';
import {mkdir,readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,extname,sep} from 'node:path';
const root=resolve('.tools/native-preview');
const server=createServer(async(req,res)=>{try{const file=resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+sep))throw Error();res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.ttf':'font/ttf'})[extname(file)]??'application/octet-stream');res.end(await readFile(file));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
await mkdir('.tools/chat-review',{recursive:true});
const browser=await chromium.launch();
try {
 for(const width of [320,393,430]){
  const p=await browser.newPage({viewport:{width,height:852},reducedMotion:'reduce'});
  const requests=[];p.on('request',r=>requests.push(new URL(r.url()).pathname));
  await p.route('**/preview-*.svg',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#5b6894"/></svg>'}));
  await p.goto(base+'/?view=delivery-review');
  await expect(p.getByText('Sending\u2026',{exact:true})).toBeVisible();
  await p.getByRole('button',{name:'Simulate interrupted send',exact:true}).click();
  await expect(p.getByText('Delivery not confirmed',{exact:true})).toBeVisible();
  await p.getByRole('button',{name:'Retry safely',exact:true}).click();
  await expect(p.getByText('Sending\u2026',{exact:true})).toBeVisible();
  await p.waitForTimeout(700);
  if(!requests.includes('/preview-small.svg'))throw Error('Thumbnail did not load');
  if(requests.includes('/preview-compat.svg')||requests.includes('/preview-original.svg')||requests.some(x=>x.includes('preview-video')))throw Error('Original media loaded without tap');
  await p.screenshot({path:`.tools/chat-review/${width}-delivery.png`});
  await p.getByRole('button',{name:'Open photo 1 of 1',exact:true}).click();
  await expect.poll(()=>requests.includes('/preview-original.svg')).toBe(true);
  if(requests.some(x=>x.includes('preview-video')))throw Error('Video loaded in background');
  await p.close();
 }
 console.log('Delivery states/retry, thumbnail-only transcript, original after tap, video idle across 320/393/430 passed. Actual component browser fixture, not iPhone.');
}finally{await browser.close();server.close();}
