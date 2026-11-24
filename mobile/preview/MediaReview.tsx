import {useState} from 'react';
import {Image,View,Text} from 'react-native';
import {SafeAreaInsetsContext} from 'react-native-safe-area-context';
import {MediaViewer} from '../MediaViewer';
import {VideoViewer} from '../MediaPlayer';
export function MediaReview({mode}:{mode:string}){const [open,setOpen]=useState(true);const context={sender:'Alex Chen',timestamp:1794854040000,caption:'A quick preview of what is coming next.'};return <SafeAreaInsetsContext.Provider value={{top:54,bottom:34,left:0,right:0}}>{!open?<Text>Viewer closed</Text>:mode==='media-video'?<VideoViewer uri="http://localhost:8769/media-review.mp4" context={context} onClose={()=>setOpen(false)} onShare={()=>{}} loadError="" onRetry={()=>{}}/>:<MediaViewer visible onClose={()=>setOpen(false)} context={context} onShare={()=>{}}><Image source={{uri:'http://localhost:8769/media-review.jpg'}} resizeMode="contain" style={{width:'100%',height:'100%'}}/></MediaViewer>}</SafeAreaInsetsContext.Provider>}
