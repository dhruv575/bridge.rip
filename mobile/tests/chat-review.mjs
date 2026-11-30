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
  const p=await browser.newPage({viewport:{width,height:852},deviceScaleFactor:2,reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/?view=chat-review');
  await expect(p.getByLabel('Message',{exact:true})).toBeVisible();
  await p.evaluate(()=>document.fonts.ready);
  const lane=await p.getByTestId('chat-navigation-lane').boundingBox();
  const surface=await p.getByTestId('chat-transcript-surface').boundingBox();
  if(!lane||!surface||lane.width!==32||lane.x!==0||surface.x!==32)throw Error('Navigation lane must reserve exactly the left 32 points');
  const first=await p.getByTestId('message-bubble-1').boundingBox();
  if(!first||first.x<lane.x+lane.width)throw Error('Message handler overlaps navigation lane');
  const gestureY=first.y+first.height/2;
  await p.mouse.move(16,gestureY);await p.mouse.down();await p.waitForTimeout(450);await p.mouse.up();
  await expect(p.getByTestId('reaction-strip')).toHaveCount(0);
  await p.mouse.move(16,gestureY);await p.mouse.down();await p.mouse.move(110,gestureY,{steps:12});await p.mouse.up();
  await expect(p.getByRole('button',{name:'Cancel reply',exact:true})).toHaveCount(0);
  const touch=await p.context().newCDPSession(p);await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:110,y:gestureY}]});for(let x=120;x<=200;x+=10){await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:gestureY}]});await p.waitForTimeout(20);}await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect(p.getByRole('button',{name:'Cancel reply',exact:true})).toBeVisible();
  await p.getByRole('button',{name:'Cancel reply',exact:true}).click();
  await expect(p.getByTestId('message-row-4')).toHaveCSS('border-left-color','rgb(233, 180, 71)');
  await expect(p.getByTestId('message-row-5')).toHaveCSS('border-left-color','rgb(233, 180, 71)');
  await expect(p.getByTestId('message-row-6')).toHaveCSS('border-left-color','rgba(0, 0, 0, 0)');
  await p.screenshot({path:`.tools/chat-review/${width}-chat.png`});
  const message=p.getByLabel('Message',{exact:true});
  await expect(p.getByRole('button',{name:'Expand composer',exact:true})).toHaveCount(0);
  await message.fill('Dinner sounds good');
  await expect(message).toHaveValue('Dinner sounds good');
  await p.getByRole('button',{name:'Send message',exact:true}).click();
  await expect(message).toHaveValue('');
  await expect(p.getByRole('button',{name:'Send message',exact:true})).toHaveCount(0);
  await p.getByRole('button',{name:'Add attachment',exact:true}).click();
  await expect(p.getByRole('button',{name:'Photos',exact:true})).toBeVisible();
  await expect(p.getByRole('button',{name:'Files',exact:true})).toBeVisible();
  await p.screenshot({path:`.tools/chat-review/${width}-attachments.png`});
  await p.keyboard.press('Escape');
  await p.reload();
  await p.getByRole('button',{name:/3 reactions. View people/}).click();
  await expect(p.getByTestId('reaction-strip')).toBeVisible();
  await p.screenshot({path:`.tools/chat-review/${width}-reactions.png`});
  if(errors.length)throw Error(errors.join('\n'));
  await p.close();
 }
 console.log('Three widths: reserved 32-point lane, no edge reply/hold capture, message swipe-to-reply, mention/reply highlights, restored compact composer, draft/send state, attachment menu, reaction overlay passed. Browser-rendered native components; not an iPhone test.');
}finally{await browser.close();server.close();}
