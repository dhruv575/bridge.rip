import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
const root=path.resolve(process.argv[2]||'.tools/gif-catalog');fs.mkdirSync(path.join(root,'media'),{recursive:true});
const manifest=path.join(root,'discovered.jsonl'),existing=fs.existsSync(manifest)?fs.readFileSync(manifest,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l)):[];
const known=new Set(existing.map(r=>r.source)),hashes=new Set(existing.map(r=>r.sha256));
const terms=['reaction','laugh','smile','cry','angry','happy','sad','dance','clap','wave','wink','hug','kiss','love','heart','celebration','party','confetti','fireworks','thumbs up','yes','no','surprise','shocked','facepalm','shrug','applause','cheer','excited','sleep','tired','bored','thinking','confused','hello','goodbye','thanks','congratulations','sorry','please','wait','popcorn','hungry','food','coffee','cat','kitten','dog','puppy','parrot','bird','penguin','panda','bear','rabbit','hamster','monkey','gorilla','fox','otter','seal','dolphin','horse','goat','sheep','lion','tiger','duck','chicken','frog','turtle','fish','butterfly','bee','bouncing','jumping','running','walking','spinning','waving','nodding','dancing','smiling','laughing','cartoon','emoji','emoticon','funny','cute','silly','fail','win','victory','magic','sparkle','rainbow','star','moon','sun','rain','snow','storm','lightning','fire','water','ocean','flower','bloom','butterflies','balloon','birthday','cake','gift','christmas','halloween','new year','robot','alien','rocket','space','astronaut','sports','football','basketball','soccer','skateboard','surfing','swing','music','guitar','drum','piano','disco','neon','pixel art'];
const userAgent='BridgeGifCatalog/1.0 (https://bridge.rip; reusable animation catalog)';
const strip=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim();
const allowed=/^(Public domain|CC0|CC BY(?:-SA)? [1-4]\.0)$/i;
let accepted=existing.length,seen=0,errors=0;
async function fetchSafe(url){for(let attempt=0;attempt<4;attempt++){const r=await fetch(url,{headers:{'User-Agent':userAgent},signal:AbortSignal.timeout(45000)});if(r.ok)return r;if(r.status===429||r.status>=500){await new Promise(r=>setTimeout(r,2000*(attempt+1)));continue;}throw Error('HTTP '+r.status);}throw Error('Source unavailable');}
for(const term of terms){
 for(let offset=0;offset<500&&accepted<10000;offset+=50){
  try{
   const url=new URL('https://commons.wikimedia.org/w/api.php');url.search=new URLSearchParams({action:'query',format:'json',generator:'search',gsrsearch:'filemime:image/gif intitle:"'+term+'" incategory:"Animated GIF files"',gsrnamespace:'6',gsrlimit:'50',gsroffset:String(offset),prop:'imageinfo',iiprop:'url|mime|size|extmetadata'});
   const data=await(await fetchSafe(url)).json();const pages=Object.values(data.query?.pages||{});if(!pages.length)break;
   for(const p of pages){seen++;const i=p.imageinfo?.[0],m=i?.extmetadata;if(!i||i.mime!=='image/gif'||i.size>10*1024*1024||i.size<100||known.has(i.descriptionurl))continue;known.add(i.descriptionurl);
    const license=strip(m?.LicenseShortName?.value);if(!allowed.test(license))continue;
    const title=strip(p.title.replace(/^File:/,'').replace(/\.gif$/i,'').replace(/_/g,' '));
    const description=strip(m?.ImageDescription?.value).slice(0,2000),artist=strip(m?.Artist?.value).slice(0,500);
    if(/equation|wave plot|quantum|QHO|Fockstate|rotator|diagram|constellation|molecule|chemical|glucose|geometry|geometric|mathematical|algorithm|polyhedron|crystal|protein|physics|trigonomet|coordinate|oscillation|waveform|simulation|fractal|mechanical|circuit|electrical|neuron|mitosis|anatomy/i.test(title+' '+description))continue;
    if(/CC BY/i.test(license)&&!artist)continue;
    if(/\b(penis|vagina|sexual|nude|naked|porn|masturb|hentai|gore|decapitat|swastika)\b/i.test(title+' '+description))continue;
    try{const bytes=Buffer.from(await(await fetchSafe(i.url)).arrayBuffer());if(bytes.length>10*1024*1024)continue;const meta=await sharp(bytes,{animated:true,limitInputPixels:100000000}).metadata();if((meta.pages||1)<2||meta.width<32||(meta.pageHeight||meta.height)<32)continue;
     const hash=crypto.createHash('sha256').update(bytes).digest('hex');if(hashes.has(hash))continue;hashes.add(hash);
     const id=hash.slice(0,8)+'-'+hash.slice(8,12)+'-4'+hash.slice(13,16)+'-a'+hash.slice(17,20)+'-'+hash.slice(20,32);
     fs.writeFileSync(path.join(root,'media',id+'.gif'),bytes);
     const record={id,title:title.slice(0,160),tags:[term],description,artist,license,licenseUrl:m?.LicenseUrl?.value||'',source:i.descriptionurl,download:i.url,sha256:hash,size:bytes.length,width:meta.width,height:meta.pageHeight||meta.height,frames:meta.pages};
     fs.appendFileSync(manifest,JSON.stringify(record)+'\n');accepted++;
    }catch{errors++;}
   }
   console.log(JSON.stringify({term,offset,accepted,seen,errors}));
   if(!data.continue)break;
   await new Promise(r=>setTimeout(r,300));
  }catch(e){console.log(JSON.stringify({term,error:e.message}));errors++;break;}
 }
 if(accepted>=10000)break;
}
console.log(JSON.stringify({complete:true,accepted,seen,errors,target:10000}));
