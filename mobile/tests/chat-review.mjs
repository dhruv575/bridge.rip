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
  await expect(p.getByTestId('message-row-4')).toHaveCSS('border-left-color','rgb(233, 180, 71)');
  await expect(p.getByTestId('message-row-5')).toHaveCSS('border-left-color','rgb(233, 180, 71)');
  await expect(p.getByTestId('message-row-6')).toHaveCSS('border-left-color','rgba(0, 0, 0, 0)');
  await p.screenshot({path:`.tools/chat-review/${width}-chat.png`});
  const message=p.getByLabel('Message',{exact:true});
  await message.fill('Dinner sounds good');
  await p.getByRole('button',{name:'Expand composer',exact:true}).click();
  await expect(message).toHaveValue('Dinner sounds good');
  const expanded=await message.boundingBox();if(expanded.height<140)throw Error('Composer did not expand');
  await p.screenshot({path:`.tools/chat-review/${width}-expanded.png`});
  await p.getByRole('button',{name:'Collapse composer',exact:true}).click();
  await p.getByRole('button',{name:'Insert emoji',exact:true}).click();
  await p.getByRole('button',{name:'Insert \u{1f600}',exact:true}).click();
  await expect(message).toHaveValue(/Dinner sounds good.*\u{1f600}/u);
  await message.fill('');
  await p.getByRole('button',{name:'Mention someone',exact:true}).click();
  await p.getByRole('button',{name:'Mention Maya Chen',exact:true}).click();
  await expect(message).toHaveValue('@Maya Chen ');
  await p.getByRole('button',{name:'Send message',exact:true}).click();
  await expect(message).toHaveValue('');
  await expect(p.getByRole('button',{name:'Send message',exact:true})).toBeDisabled();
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
 console.log('Three widths: mention/reply highlights, composer expansion/draft preservation, emoji, mentions, send state, attachment menu, reaction overlay passed. Browser-rendered native components; not an iPhone test.');
}finally{await browser.close();server.close();}
