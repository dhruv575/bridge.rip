import {configureSearchStorage} from "../shared/searchHistory";
export function installWebSearchCache(owner:string,secret:string,isCurrent:()=>boolean){
 const key=crypto.subtle.digest("SHA-256",new TextEncoder().encode("Bridge search cache v1\0"+secret)).then(bytes=>crypto.subtle.importKey("raw",bytes,"AES-GCM",false,["encrypt","decrypt"]));
 const db=()=>new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open("bridge-search",1);r.onupgradeneeded=()=>r.result.createObjectStore("snapshots");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 const aad=(scope:string)=>new TextEncoder().encode("bridge-search-v1:"+owner+":"+scope);
 configureSearchStorage({
  async read(scope){const connection=await db();try{const row:any=await new Promise((resolve,reject)=>{const r=connection.transaction("snapshots").objectStore("snapshots").get(owner+":"+scope);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});if(!row||!isCurrent())return;const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:row.iv,additionalData:aad(scope)},await key,row.ciphertext);if(!isCurrent())return;return JSON.parse(new TextDecoder().decode(plain));}finally{connection.close();}},
  async write(scope,value){if(!isCurrent())return;const iv=crypto.getRandomValues(new Uint8Array(12));const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad(scope)},await key,new TextEncoder().encode(JSON.stringify(value)));if(!isCurrent())return;const connection=await db();try{await new Promise<void>((resolve,reject)=>{const tx=connection.transaction("snapshots","readwrite");tx.objectStore("snapshots").put({iv,ciphertext},owner+":"+scope);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});}finally{connection.close();}}
 });
}
