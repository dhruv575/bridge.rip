import {chromium,expect} from '@playwright/test';
import {readFile,mkdir} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,extname,sep} from 'node:path';
const root=resolve('dist');
const server=createServer(async(req,res)=>{try{const file=resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+sep))throw Error();res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.ttf':'font/ttf'})[extname(file)]??'application/octet-stream');res.end(await readFile(file));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch();
await mkdir('.tools/onboarding-review',{recursive:true});
try{
 const p=await browser.newPage({viewport:{width:1024,height:850}});
 p.on('pageerror',e=>console.log('PAGE ERROR',e.stack));
 let servers=[],writes=[],failSave=true,failLoad=true;
 const groups=[{id:'friends',name:'Weekend plans',kind:'group'},{id:'family',name:'Family',kind:'group'}];
 await p.route('**/api/**',async route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   let body={},status=200;
   if(path==='/api/me')body={id:'review-account',linked:true};
   else if(path==='/api/servers'&&req.method()==='GET')body=servers;
   else if(path==='/api/groups')body=servers.length?groups:[];
   else if(path==='/api/groups/available'){if(failLoad){failLoad=false;status=500;body={error:'Could not load Signal chats. Retry.'};}else body=groups;}
   else if(path==='/api/servers'&&req.method()==='POST'){
     const value=req.postDataJSON();writes.push(value);
     if(failSave){failSave=false;status=500;body={error:'Could not confirm creation. Try again.'};}
     else{body={...value,id:value.requestId,people:[]};servers=[body];}
   }
   else if(path.startsWith('/api/history'))body={messages:[],next:null,cursor:'0',groups:{}};
   else if(path==='/api/members')body=[];
   else if(path==='/api/messages/sync')body={reset:true,cursor:0,hasMore:false,messages:[],removed:[]};
   await route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
 });
 await p.goto('http://127.0.0.1:'+server.address().port);
 await expect(p.getByRole('heading',{name:'Create a server'})).toBeVisible();
 await p.getByLabel('Server name',{exact:true}).fill('Friends');
 await p.getByRole('button',{name:'Lagoon',exact:true}).click();
 await p.getByRole('button',{name:'Wave',exact:true}).click();
 await p.waitForTimeout(100);
 const chosenIcon=await p.getByAltText('Your server icon').getAttribute('src');
 await p.getByRole('button',{name:'Continue on iPhone',exact:true}).click();
 await expect(p.getByRole('heading',{name:'Scan with Bridge'})).toBeVisible();
 await p.getByRole('button',{name:'Continue on iPhone',exact:true}).click();
 await p.getByRole('button',{name:'Choose chats',exact:true}).click();
 await expect(p.getByRole('alert')).toHaveText('Could not load Signal chats. Retry.');
 await p.getByRole('button',{name:'Refresh chats',exact:true}).click();
 await p.getByRole('checkbox',{name:'W Weekend plans'}).check();
 await p.getByRole('button',{name:/Back$/}).click();
 await expect(p.getByLabel('Server name',{exact:true})).toHaveValue('Friends');
 await p.getByRole('button',{name:'Try onboarding',exact:true}).click();
 const dialog=p.getByRole('dialog');
 await dialog.getByRole('button',{name:'Connect Signal',exact:true}).click();
 await dialog.getByRole('button',{name:'Simulate connection',exact:true}).click();
 await dialog.getByLabel('Server name',{exact:true}).fill('Mock only');
 await dialog.getByRole('button',{name:'Choose chats',exact:true}).click();
 await dialog.getByRole('checkbox',{name:'W Weekend plans'}).check();
 await dialog.getByRole('button',{name:/Preview server/}).click();
 await expect(dialog.getByRole('heading',{name:'Your server is ready'})).toBeVisible();
 if(writes.length)throw Error('Mock created a real server');
 await dialog.getByRole('button',{name:'Finish preview'}).click();
 await expect(p.getByLabel('Server name',{exact:true})).toHaveValue('Friends');
 await p.getByRole('button',{name:'Choose chats',exact:true}).click();
 await p.getByRole('button',{name:/Create server/}).click();
 await expect(p.getByRole('alert')).toHaveText('Could not confirm creation. Try again.');
 await expect(p.getByRole('checkbox',{name:'W Weekend plans'})).toBeChecked();
 await p.screenshot({path:'.tools/onboarding-review/web-retry.png'});
 await p.getByRole('button',{name:/Create server/}).click();
 await expect(p.getByRole('heading',{name:'Your server is ready'})).toBeVisible();
 if(writes[1].icon!==chosenIcon)throw Error('Customized icon was not saved');
 await p.screenshot({path:'.tools/onboarding-review/after-save.png'});
 await p.getByRole('button',{name:'Open server',exact:true}).click();
 if(writes.length!==2||writes[0].requestId!==writes[1].requestId)throw Error('Retry did not retain creation ID');
 await p.reload();
 await expect(p.getByRole('button',{name:'Try onboarding'})).toBeVisible();
 await expect(p.getByRole('heading',{name:'Create a server'})).toHaveCount(0);
 for(const width of [320,393,430]){
  const page=await browser.newPage({viewport:{width,height:852}});const requests=[];
  page.on('request',r=>{if(r.url().includes('/api/'))requests.push(r.url());});
  await page.goto('http://127.0.0.1:'+server.address().port+'/?preview=onboarding');
  await page.getByRole('button',{name:'Connect Signal',exact:true}).click();
  await page.getByRole('button',{name:'Simulate connection',exact:true}).click();
  await page.getByLabel('Server name',{exact:true}).fill('Weekend people');
  await page.getByRole('button',{name:'Lagoon',exact:true}).click();
  await page.getByRole('button',{name:'Wave',exact:true}).click();
  await page.screenshot({path:`.tools/onboarding-review/web-${width}-customize.png`});
  const action=await page.getByRole('button',{name:'Choose chats',exact:true}).boundingBox();
  if(!action||action.y+action.height>852)throw Error('Primary action fell below viewport');
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Horizontal overflow');
  const preset=await page.getByAltText('Your server icon').getAttribute('src');
  await page.getByLabel('Server icon',{exact:true}).setInputFiles({name:'my-icon.png',mimeType:'image/png',buffer:Buffer.from(preset.split(',')[1],'base64')});
  await expect(page.getByRole('button',{name:'Wave',exact:true})).toHaveAttribute('aria-pressed','false');
  const upload=await page.getByAltText('Your server icon').getAttribute('src');
  await page.getByRole('button',{name:'Choose chats',exact:true}).click();
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await expect(page.getByAltText('Your server icon')).toHaveAttribute('src',upload);
  await page.getByRole('button',{name:'Choose chats',exact:true}).click();
  await page.getByRole('checkbox',{name:'W Weekend plans'}).check();
  await page.getByRole('button',{name:/Preview server/}).click();
  await expect(page.getByText('This is your preview. Nothing was created.')).toBeVisible();
  await page.getByRole('button',{name:'Preview channel Weekend plans',exact:true}).click();
  await expect(page.getByText('Your conversation will live here.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Back to preview channels',exact:true}).click();
  await expect(page.getByRole('button',{name:'Preview channel Weekend plans',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Finish preview'}).click();
  await expect(page.getByRole('button',{name:'Connect Signal',exact:true})).toBeVisible();
  if(requests.length)throw Error('Standalone preview made API requests');
  await page.close();
 }
 console.log('Web: first-server setup, handoff, failed discovery/save recovery, retained draft/selection, idempotent retry, isolated full mock flow, returning-account bypass.');
}finally{await browser.close();server.close();}
