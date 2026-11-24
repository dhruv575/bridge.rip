import {chromium,expect} from '@playwright/test';
import {mkdir,readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,extname,sep} from 'node:path';
const root=resolve('mobile/preview-dist');
const server=createServer(async(req,res)=>{try{const file=resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+sep))throw Error();res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.ttf':'font/ttf'})[extname(file)]??'application/octet-stream');res.end(await readFile(file));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
await mkdir('.tools/reaction-review',{recursive:true});
const browser=await chromium.launch();
try {
for(const [width,height] of [[320,568],[393,852],[430,932]]){
 for(const place of ['top','middle','bottom']){
 const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:2});
 await p.goto(`${base}/?view=reaction-review&place=${place}`);
 await p.getByRole('button',{name:/reactions. View people/}).first().click();
 const strip=p.getByTestId('reaction-strip');await expect(strip).toBeVisible();
 await p.waitForTimeout(300);
 const bar=await strip.boundingBox(),bubble=await p.getByTestId('message-bubble-review').boundingBox();
 if(!(bar.y+bar.height<=bubble.y || bar.y>=bubble.y+bubble.height))throw Error(`strip overlaps bubble ${width} ${place}: ${JSON.stringify({bar,bubble})}`);
 const glyph=p.getByTestId('reaction-strip').getByTestId('reaction-emoji').first();
 await expect(glyph).toHaveCSS('line-height','40px');
 const g=await glyph.boundingBox();if(g.y<bar.y||g.y+g.height>bar.y+bar.height)throw Error('glyph clips vertically');
 await p.getByRole('button',{name:'Show people who reacted'}).click();
 await expect(p.getByText('Arush',{exact:true})).toBeVisible();
 await p.waitForTimeout(260);
 const people=await p.getByTestId('reaction-people').boundingBox();
 if(!(people.y+people.height<=bar.y || people.y>=bar.y+bar.height))throw Error(`people overlap strip ${width} ${place}`);
 await p.screenshot({path:`.tools/reaction-review/${width}-${place}.png`});
 await p.getByRole('button',{name:'Close reactions',exact:true}).click({position:{x:2,y:2}});
 await expect(strip).not.toBeVisible();
 await p.close();
 }
}
for(const incoming of [false,true]){
 const p=await browser.newPage({viewport:{width:393,height:852},reducedMotion:'reduce'});
 await p.goto(base+'/?view=reaction-review'+(incoming?'&incoming=1':''));
 const bubble=await p.getByTestId('message-bubble-review').boundingBox();
 const badges=await p.getByTestId('reaction-badges-review').boundingBox();
 if(incoming ? Math.abs(badges.x+badges.width-(bubble.x+bubble.width-8))>2 : Math.abs(badges.x-(bubble.x+8))>2)throw Error('Incorrect reaction alignment');
 await p.getByRole('button',{name:/reactions. View people/}).first().click();
 await expect(p.getByTestId('reaction-strip')).toBeVisible();
 await p.getByRole('button',{name:'Show people who reacted'}).click();
 await expect(p.getByText('Arush',{exact:true})).toBeVisible();
 await p.getByRole('button',{name:'Close reactions',exact:true}).click({position:{x:2,y:2}});
 await expect(p.getByTestId('reaction-strip')).not.toBeVisible();
 await p.close();
}
const p=await browser.newPage({viewport:{width:393,height:852}});
await p.goto(base+'/?view=reaction-review&fail=1');
await p.getByRole('button',{name:/reactions. View people/}).first().click();
const remove=p.getByRole('button',{name:'Remove \u{1f44d}',exact:true});await remove.click();
await expect(p.getByRole('alert').first()).toContainText('Could not confirm');
await remove.click();
const requests=await p.evaluate(()=>globalThis.__reactionRequests);
if(requests.length!==2||requests[0].data.remove!==true||requests[0].data.requestId!==requests[1].data.requestId)throw Error('Retry lost idempotency/removal semantics');
await p.goto(base+'/?view=reaction-review');
await p.getByRole('button',{name:/reactions. View people/}).first().click();
await p.getByRole('button',{name:'Remove \u{1f44d}',exact:true}).click();
await expect(p.getByTestId('review-refresh-count')).toHaveText('1');
await expect(p.getByTestId('reaction-strip')).not.toBeVisible();
await p.goto(base+'/?view=actions');
await expect(p.getByTestId('reaction-strip')).toBeVisible();
await p.waitForTimeout(300);
await p.screenshot({path:'.tools/reaction-review/full-chat-compact.png'});
await p.getByRole('button',{name:'Show people who reacted'}).click();
await p.screenshot({path:'.tools/reaction-review/full-chat-expanded.png'});
console.log('9 viewport/position checks; emoji metrics; people expansion; dismissal; removal and idempotent retry passed.');
} finally {await browser.close();server.close();}
