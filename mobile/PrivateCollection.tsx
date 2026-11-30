import {CatalogGallery} from "./CatalogGallery";
import type {CatalogEntry} from "../src/CatalogGallery";
import {useEffect,useRef,useState} from 'react';
import {Alert,FlatList,Pressable,TextInput,View,ActivityIndicator} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Crypto from 'expo-crypto';
import {Body} from '../packages/ui/src/native';
import {AppSheet,ActionButton} from './Ui';
import {PrivateImage} from './PrivateImage';
import {decodeNative,nativeMedia} from './vault';
import type {Upload} from '../shared/types';
import type {CollectionItem} from '../src/PrivateCollection';
const input={color:'#f5f5f5',backgroundColor:'#282b30',borderRadius:14,padding:14,fontSize:16};
export function PrivateCollection({server,token,group,request,onClose,onAttach,uploads}:{server:string;token:string;group:string;request:(path:string,data?:any,method?:string)=>Promise<any>;onClose:()=>void;onAttach:(file:Upload,credit?:string)=>void;uploads:Upload[]}){
 const [browse,setBrowse]=useState(false);
 const [items,setItems]=useState<CollectionItem[]>([]),[query,setQuery]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const [file,setFile]=useState<{uri:string;id:string}|null>(null),[title,setTitle]=useState(''),[tags,setTags]=useState('');
 const alive=useRef(true),temp=useRef('');
 useEffect(()=>{alive.current=true;void request('/collection').then(v=>{if(alive.current)setItems(v);}).catch(e=>{if(alive.current)setError(e.message);}).finally(()=>{if(alive.current)setLoading(false);});return()=>{alive.current=false;if(temp.current)void FileSystem.deleteAsync(temp.current,{idempotent:true});};},[]);
 async function act(work:()=>Promise<void>){if(busy)return;setBusy(true);setError('');try{await work();}catch(e){if(alive.current)setError((e as Error).message);}finally{if(alive.current)setBusy(false);}}
 async function upload(uri:string,path:string,method:'PUT'|'POST',headers:Record<string,string>){
  const task=FileSystem.createUploadTask(server+'/api'+path,uri,{httpMethod:method,uploadType:FileSystem.FileSystemUploadType.BINARY_CONTENT,headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream',...headers}});
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{const response=await Promise.race([task.uploadAsync(),new Promise<never>((_,reject)=>{timer=setTimeout(()=>{void task.cancelAsync();reject(Error('Upload timed out. Please retry.'));},30000);})]);if(!response)throw Error('Upload cancelled');let data:any;try{data=JSON.parse(response.body);}catch{throw Error('Unexpected upload response');}if(response.status!==200)throw Error(data.error||'Upload failed');return decodeNative(data);}finally{clearTimeout(timer);}
 }
 async function choose(){const result=await DocumentPicker.getDocumentAsync({type:['image/gif','image/png','image/jpeg','image/webp'],copyToCacheDirectory:true});if(result.canceled)return;const asset=result.assets[0];if((asset.size??0)>10*1024*1024){await FileSystem.deleteAsync(asset.uri,{idempotent:true});throw Error('Choose an image under 10 MB');}if(!alive.current){await FileSystem.deleteAsync(asset.uri,{idempotent:true});return;}temp.current=asset.uri;setFile({uri:asset.uri,id:Crypto.randomUUID()});setTitle(asset.name.replace(/\.[^.]+$/,''));setTags('');}
 async function save(){if(!file)return;const item=await upload(file.uri,'/collection/'+file.id,'PUT',{'X-Collection-Meta':encodeURIComponent(JSON.stringify({title:title.trim(),tags:tags.split(',').map(t=>t.trim()).filter(Boolean)}))});if(!alive.current)return;setItems(rows=>[item,...rows.filter(r=>r.id!==item.id)]);await FileSystem.deleteAsync(file.uri,{idempotent:true});temp.current='';setFile(null);}
 async function pick(item:CollectionItem|CatalogEntry){if(uploads.length>=10||uploads.reduce((n,f)=>n+f.size,0)+item.size>25*1024*1024)throw Error("Attach up to 10 files, totaling 25 MB.");const data=await nativeMedia(server,item.url,token);if(!alive.current)return;const uri=FileSystem.cacheDirectory+'collection-'+Crypto.randomUUID();try{await FileSystem.writeAsStringAsync(uri,data.base64,{encoding:FileSystem.EncodingType.Base64});const uploaded=await upload(uri,'/uploads?group='+encodeURIComponent(group),'POST',{'X-File-Name':encodeURIComponent(item.title+'.'+item.mime.split('/')[1])});if(alive.current){const credit='license' in item&&/^CC BY/i.test(item.license)?`${item.title} ? ${item.artist}. ${item.license}: ${item.licenseUrl}. Source: ${item.source}`:undefined;onAttach(uploaded,credit);onClose();}}finally{await FileSystem.deleteAsync(uri,{idempotent:true});}}
 return <AppSheet visible title="Your collection" onClose={()=>{if(!busy)onClose();}} scroll={false}>
  <View style={{padding:16,gap:12,flex:1}}><Body style={{color:'#a3a5aa'}}>Private to your Bridge account</Body>
  {!!error&&<Body accessibilityRole="alert" style={{color:'#ff9b9b'}}>{error}</Body>}
  <View style={{flexDirection:"row",gap:8}}>{[false,true].map(v=><Pressable key={String(v)} disabled={busy} onPress={()=>setBrowse(v)} style={{padding:12,borderRadius:12,backgroundColor:browse===v?"#373a40":"transparent"}}><Body>{v?"Browse GIFs":"Your collection"}</Body></Pressable>)}</View>
  {browse?<CatalogGallery server={server} token={token} request={request} busy={busy} onPick={item=>void act(()=>pick(item))}/>:file?<><TextInput style={input} value={title} onChangeText={setTitle} placeholder="Title" placeholderTextColor="#aaa" maxLength={80}/><TextInput style={input} value={tags} onChangeText={setTags} placeholder="Tags, separated by commas" placeholderTextColor="#aaa"/><Pressable disabled={busy||!title.trim()} onPress={()=>void act(save)} style={{...input,alignItems:'center'}}><Body>{busy?'Saving...':'Save to collection'}</Body></Pressable><Pressable disabled={busy} onPress={()=>{void FileSystem.deleteAsync(file.uri,{idempotent:true});temp.current='';setFile(null);}}><Body>Cancel</Body></Pressable></>:<>
  <View style={{flexDirection:'row',gap:8}}><TextInput style={{...input,flex:1}} value={query} onChangeText={setQuery} placeholder="Search titles and tags" placeholderTextColor="#aaa"/><ActionButton label="Add GIF or image from Files" icon="plus" disabled={busy} onPress={()=>void act(choose)}/></View>
  {loading?<ActivityIndicator/>:<FlatList data={items.filter(i=>(i.title+' '+i.tags.join(' ')).toLowerCase().includes(query.trim().toLowerCase()))} numColumns={2} keyExtractor={i=>i.id} columnWrapperStyle={{gap:12}} contentContainerStyle={{gap:12}} ListEmptyComponent={<Body style={{paddingVertical:40,textAlign:'center',color:'#aaa'}}>Add your favorite GIFs and reaction images.</Body>} renderItem={({item})=><View style={{width:'48%',gap:6}}><Pressable disabled={busy} accessibilityLabel={'Attach '+item.title} onPress={()=>void act(()=>pick(item))}><PrivateImage source={{uri:server+item.url,headers:{Authorization:'Bearer '+token}}} style={{width:'100%',aspectRatio:1,borderRadius:16,backgroundColor:'#282b30'}} resizeMode="contain"/></Pressable><View style={{flexDirection:'row',alignItems:'center'}}><Body numberOfLines={1} style={{flex:1,fontSize:14}}>{item.title}</Body><ActionButton label={'Remove '+item.title} icon="close" disabled={busy} onPress={()=>Alert.alert('Remove from collection?','Sent messages stay unchanged.',[{text:'Cancel',style:'cancel'},{text:'Remove',style:'destructive',onPress:()=>void act(async()=>{await request('/collection/'+item.id,undefined,'DELETE');if(alive.current)setItems(rows=>rows.filter(i=>i.id!==item.id));})}])}/></View></View>}/>}</>}
  {busy&&<ActivityIndicator accessibilityLabel="Working"/>}<Body style={{fontSize:12,color:'#aaa'}}>Selecting an item adds it to your draft.</Body></View>
 </AppSheet>;
}
