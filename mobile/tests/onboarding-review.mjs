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
  const errors=[],api=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().includes('/api/'))api.push(r.url());});
  await p.goto(base+'/?view=onboarding');
  await expect(p.getByText('Your chats, together',{exact:false})).toBeVisible();
  await p.getByRole('button',{name:'Connect Signal',exact:true}).click();
  await p.getByRole('button',{name:'Simulate connection',exact:true}).click();
  await p.getByLabel('Server name',{exact:true}).fill('Weekend people');
  await p.getByRole('button',{name:'Edit server icon',exact:true}).click();
  await p.getByRole('button',{name:'Iris Spark',exact:true}).click();
  await expect(p.getByRole('button',{name:'Iris Spark',exact:true})).toHaveAttribute('aria-selected','true');
  await p.screenshot({path:`.tools/chat-review/${width}-onboarding-name.png`});
  await p.getByRole('button',{name:'Close icon picker',exact:true}).click();
  await expect(p.getByRole('button',{name:'Iris Spark',exact:true})).toHaveCount(0);
  await p.getByRole('button',{name:'Edit server icon',exact:true}).click();
  await expect(p.getByRole('button',{name:'Iris Spark',exact:true})).toHaveAttribute('aria-selected','true');
  const icon=p.getByLabel('Your server icon',{exact:true});
  const before=await icon.boundingBox();
  await p.getByRole('button',{name:'Choose chats',exact:true}).click();
  await expect.poll(async()=> (await icon.boundingBox())?.width).toBeLessThan(50);
  const docked=await icon.boundingBox();
  if(!before||!docked||docked.width>=before.width||docked.x>=before.x)throw Error('Icon did not dock into rail');
  await p.getByRole('button',{name:'Weekend plans',exact:true}).click();
  await p.getByRole('button',{name:'The dinner club',exact:true}).click();
  await p.getByRole('button',{name:'Back',exact:true}).click();
  await expect(p.getByLabel('Server name',{exact:true})).toHaveValue('Weekend people');
  await p.getByRole('button',{name:'Choose chats',exact:true}).click();
  await expect(p.getByRole('button',{name:/Preview server . 2 chats/})).toBeEnabled();
  await p.screenshot({path:`.tools/chat-review/${width}-onboarding-chats.png`});
  await p.getByRole('button',{name:/Preview server . 2 chats/}).click();
  await expect(p.getByText('This is your preview. Nothing was created.',{exact:true})).toBeVisible();
  await p.screenshot({path:`.tools/chat-review/${width}-onboarding-done.png`});
  await p.getByRole('button',{name:'Preview channel The dinner club',exact:true}).click();
  await expect(p.getByText('Your conversation will live here.',{exact:true})).toBeVisible();
  await p.screenshot({path:`.tools/chat-review/${width}-onboarding-conversation.png`});
  await p.getByRole('button',{name:'Back to preview channels',exact:true}).click();
  await expect(p.getByRole('button',{name:'Preview channel Weekend plans',exact:true})).toBeVisible();
  await p.goto(base+'/?view=link-review');
  await expect(p.getByRole('link',{name:'https://example.com/story',exact:true})).toHaveCSS('color','rgb(116, 181, 255)');
  if(api.length)throw Error('Mock performed API requests: '+api.join(','));
  if(errors.length)throw Error(errors.join('\n'));
  await p.close();
 }
 console.log('Native onboarding preview at 320/393/430: complete flow, Back retains name/selections, zero API requests.');
}finally{await browser.close();server.close();}
