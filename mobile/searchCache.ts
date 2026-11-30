import * as Crypto from "expo-crypto";
import * as FileSystem from "expo-file-system/legacy";
import {configureSearchStorage} from "../shared/searchHistory";
export function installNativeSearchCache(owner:string,secret:string,isCurrent:()=>boolean){
 const key=Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,"Bridge search cache v1\0"+secret,{encoding:Crypto.CryptoEncoding.HEX}).then(hex=>Crypto.AESEncryptionKey.import(hex,"hex"));
 const aad=(scope:string)=>new TextEncoder().encode("bridge-search-v1:"+owner+":"+scope);
 const path=async(scope:string)=>FileSystem.cacheDirectory+"bridge-search-"+await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,owner+":"+scope)+".encrypted";
 configureSearchStorage({
  async read(scope){if(!isCurrent())return;const file=await path(scope);if(!(await FileSystem.getInfoAsync(file)).exists)return;const cipher=await FileSystem.readAsStringAsync(file);const bytes=await Crypto.aesDecryptAsync(Crypto.AESSealedData.fromCombined(cipher),await key,{additionalData:aad(scope)});if(!isCurrent())return;return JSON.parse(new TextDecoder().decode(bytes));},
  async write(scope,value){if(!isCurrent())return;const sealed=await Crypto.aesEncryptAsync(new TextEncoder().encode(JSON.stringify(value)),await key,{additionalData:aad(scope)});const cipher=await sealed.combined("base64");if(!isCurrent())return;await FileSystem.writeAsStringAsync(await path(scope),cipher);}
 });
}
