import { readFileSync } from "node:fs";
import { exportDesktopHistory } from "./export-desktop-history.ts";
import { historyBatches } from "./history-batches.ts";

// Config must live outside the checkout with owner-only permissions. No plaintext
// export or private Signal/history keys leave this process. Uploads are scoped jobs.
const config=JSON.parse(readFileSync(process.argv[2],"utf8").replace(/^\uFEFF/,""));
const origin=new URL(config.url);
if(origin.protocol!=="https:"||origin.pathname!=="/")throw Error("Use an HTTPS server origin");
async function api(path:string,body?:unknown){
  // History batches deduplicate by message identity; replay after a transport
  // failure is safe. This does not apply to sending Signal messages.
  for(let attempt=0;;attempt++) {
    try {
      const response=await fetch(new URL("/api/history-source/"+path,origin),{method:body?"POST":"GET",headers:{Authorization:"Bearer "+config.token,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(45000)});
      if(!response.ok)throw Object.assign(Error("History source request failed"),{status:response.status});
      return await response.json();
    } catch(error) {
      const status=Number((error as any)?.status)||0;
      if(attempt>=2||(status>0&&status!==429&&status<500))throw error;
      await new Promise(r=>setTimeout(r,status===429?60000:2000*(attempt+1)));
    }
  }
}
let stopped=false;process.on("SIGTERM",()=>{stopped=true;});process.on("SIGINT",()=>{stopped=true;});
async function tick(){
  const {job}=await api("job");if(!job)return;
  try {
    const history=await exportDesktopHistory({groups:job.groups,members:job.members});
    if(history.account!==job.account)throw Error("Signal Desktop account does not match Bridge");
    const total=history.messages.length;
    for(const {processed,batch} of historyBatches(history)){
      await api("batch",{id:job.id,lease:job.lease,processed,total,batch});
      // Leave room for normal foreground traffic in the shared account budget.
      await new Promise(r=>setTimeout(r,750));
    }
    await api("batch",{id:job.id,lease:job.lease,processed:total,total,done:true});
    console.log(JSON.stringify({event:"history_complete",processed:total}));
  } catch(error) {
    await api("batch",{id:job.id,lease:job.lease,processed:0,total:0,failed:true}).catch(()=>{});
    console.error(JSON.stringify({event:"history_retry",status:Number((error as any)?.status)||0}));
  }
}
while(!stopped){try{await tick();}catch{console.error("History source offline; retrying.");}if(process.argv.includes("--once"))break;await new Promise(r=>setTimeout(r,15000));}
