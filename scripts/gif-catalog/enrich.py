"""Local-only GIF caption/OCR enrichment. Safe to resume; originals never reach a model API."""
import argparse,json,re,time,hashlib,os
from pathlib import Path
from PIL import Image,ImageOps
parser=argparse.ArgumentParser();parser.add_argument('--root',default='.tools/gif-catalog');parser.add_argument('--limit',type=int,default=10000);parser.add_argument('--watch',action='store_true');args=parser.parse_args()
root=Path(args.root);out=root/'enriched.jsonl';done=set()
if out.exists():
 for line in out.read_text(encoding='utf-8').splitlines():done.add(json.loads(line)['id'])
import torch
from transformers import AutoProcessor,Florence2ForConditionalGeneration
from huggingface_hub import model_info
repo='florence-community/Florence-2-base';revision=model_info(repo).sha
(root/'model.json').write_text(json.dumps({'repository':repo,'revision':revision,'tasks':['DETAILED_CAPTION','OCR']}))
device='cuda' if torch.cuda.is_available() else 'cpu';dtype=torch.float16 if device=='cuda' else torch.float32
torch.set_num_threads(2)
model=Florence2ForConditionalGeneration.from_pretrained(repo,revision=revision,torch_dtype=dtype).to(device).eval()
processor=AutoProcessor.from_pretrained(repo,revision=revision)
def infer(frame,task):
 inputs=processor(text=task,images=frame,return_tensors='pt').to(device,dtype)
 with torch.inference_mode():ids=model.generate(**inputs,max_new_tokens=100,num_beams=1,do_sample=False)
 text=processor.batch_decode(ids,skip_special_tokens=False)[0]
 result=processor.post_process_generation(text,task=task,image_size=frame.size).get(task,'')
 return re.sub(r'<[^>]+>','',str(result)).strip()
reject=re.compile(r'\b(quantum|QHO|Fockstate|squeezed|rotator|diagram|constellation|star chart|map of|equation|molecule|chemical|glucose|geometry|geometric|function plot|mathematical|algorithm|pendulum|polyhedron|crystal|protein|physics|mechanism|proof|trigonomet|coordinate|oscillation|waveform|simulation|fractals?|mechanical|circuit|electrical|neuron|mitosis|anatomy|surgery|anatomical|naked|nude|porn|sexual|penis|vagina|hentai|gore|swastika)\b',re.I)
reactions={'happy':['happy','smile','smiling','laugh','laughing','joy'],'love':['heart','kiss','hug','love'],'celebrate':['dance','dancing','party','confetti','cheer','clap','applause','firework'],'sad':['cry','crying','tear','sad'],'surprised':['surprise','shocked','amazed'],'hello':['wave','waving','hello'],'sleepy':['sleep','sleeping','yawn','tired'],'angry':['angry','rage','mad'],'yes':['nod','nodding','thumbs up'],'no':['shaking head','nope'],'cute':['kitten','puppy','cute'],'hungry':['eating','food','hungry'],'thinking':['thinking','confused','ponder']}
while len(done)<args.limit:
 rows=[json.loads(l) for l in (root/'discovered.jsonl').read_text(encoding='utf-8').splitlines() if l.strip()] if (root/'discovered.jsonl').exists() else []
 if out.exists():
  done.update(json.loads(line)['id'] for line in out.read_text(encoding='utf-8').splitlines() if line.strip())
 pending=[r for r in rows if r['id'] not in done and 'emoji' not in r['tags']]
 for r in pending:
  if r["id"] in done:continue
  try:
   if reject.search(r['title']+' '+r['description']):result={'id':r['id'],'accepted':False,'reason':'not a chat animation'}
   else:
    with Image.open(root/'media'/(r['id']+'.gif')) as im:
     is_emoji='emoji' in r['tags'];samples=[im.n_frames//2] if is_emoji else sorted(set([0,min(im.n_frames-1,im.n_frames//2)]));captions=[];texts=[]
     for idx in samples:
      im.seek(idx);frame=im.convert('RGB');frame.thumbnail((768,768));captions.append(infer(frame,'<DETAILED_CAPTION>'));texts.append('' if is_emoji else infer(frame,'<OCR>'))
     im.seek(samples[-1]);thumbnail=im.convert('RGB');thumbnail.thumbnail((256,256));thumbnail.save(root/'media'/(r['id']+'.webp'),'WEBP',quality=75)
    caption=' '.join(dict.fromkeys(captions))[:2000];ocr=' '.join(dict.fromkeys(texts))[:2000];text=(r['title']+' '+caption+' '+ocr).lower()
    tags=list(dict.fromkeys(r['tags']+[tag for tag,words in reactions.items() if any(w in text for w in words)]))
    result={**{k:v for k,v in r.items() if k not in ['download','description']},'caption':caption,'ocr':ocr,'tags':tags,'accepted':not bool(reject.search(caption+' '+ocr)) and ('emoji' in tags or bool(re.search(r'\b(laugh|smil|cry|angry|happy|sad|danc|clap|wave|wink|hug|kiss|love|heart|celebrat|party|confetti|thumb|surpris|shock|shrug|applause|cheer|excit|sleep|tired|bored|confus|hello|goodbye|thank|congrat|sorry|popcorn|hungry|cat|kitten|dog|puppy|parrot|bird|penguin|panda|bear|rabbit|hamster|monkey|gorilla|fox|otter|seal|dolphin|horse|goat|sheep|lion|tiger|duck|chicken|frog|turtle|fish|butterfly|bee|cute|funny|silly|fail|victory|balloon|birthday|cake|christmas|halloween)\w*', text, re.I))),'modelRevision':revision}
   with out.open('a',encoding='utf-8') as f:f.write(json.dumps(result,ensure_ascii=False)+'\n')
   done.add(r['id']);print(json.dumps({'processed':len(done),'accepted':result['accepted'],'title':r['title']}),flush=True)
  except Exception as e:print(json.dumps({'id':r['id'],'error':str(e)}),flush=True)
 if not args.watch:break
 time.sleep(10)
