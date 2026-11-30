import * as Crypto from "expo-crypto";
import * as FileSystem from "expo-file-system/legacy";
import {ChatStore} from "../shared/chatStore";
let current:ChatStore|undefined;
let generation=0;
let writes=Promise.resolve();
export function nativeChats(){return current;}
export function closeNativeChats(){generation++;current?.close();current=undefined;}
export function installNativeChats(owner:string,secret:string,isCurrent:()=>boolean){
 closeNativeChats();
 const epoch=generation;const valid=()=>epoch===generation&&isCurrent();
 const key=Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,"Bridge chats v1\0"+secret).then(hex=>Crypto.AESEncryptionKey.import(hex,"hex"));
 const aad=new TextEncoder().encode("bridge-chats-v1:"+owner);
 const path=Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,owner).then(hash=>FileSystem.documentDirectory+"bridge-chats-"+hash+".encrypted");
 current=new ChatStore({
  async read(){await writes.catch(()=>{});const file=await path;if(!valid()||!(await FileSystem.getInfoAsync(file)).exists)return;const cipher=await FileSystem.readAsStringAsync(file);if(cipher.length>16*1024*1024)throw Error("Cache too large");const bytes=await Crypto.aesDecryptAsync(Crypto.AESSealedData.fromCombined(cipher),await key,{additionalData:aad});if(!valid())return;return JSON.parse(new TextDecoder().decode(bytes));},
  async write(value){
   const task=writes.catch(()=>{}).then(async()=>{
    if(!valid())throw Error("Session changed");
    const sealed=await Crypto.aesEncryptAsync(new TextEncoder().encode(JSON.stringify(value)),await key,{additionalData:aad});
    const cipher=await sealed.combined("base64"),file=await path;
    if(!valid())throw Error("Session changed");
    // Installed Expo iOS implementation uses Data.write(options: .atomic).
    await FileSystem.writeAsStringAsync(file,cipher);
   });
   writes=task;return task;
  }
 });
}
