/** Bounded long poll: inspect cheap local revisions, not signal-cli, while idle. */
export async function waitForChange(changed:()=>boolean,signal:AbortSignal,ms:number){
 if(signal.aborted||changed()||ms<=0)return;
 await new Promise<void>((resolve)=>{
  const done=()=>{clearInterval(tick);clearTimeout(end);signal.removeEventListener("abort",done);resolve();};
  const tick=setInterval(()=>{if(changed())done();},200);
  const end=setTimeout(done,ms);
  signal.addEventListener("abort",done,{once:true});
 });
}
