import { useEffect, useRef, useState, type ImgHTMLAttributes, type AnchorHTMLAttributes } from "react";
import { privateBlob } from "./webVault";
const protectedMedia=(url:string)=>/^\/api\/(photos|files|collection|catalog)\//.test(url);
function usePrivateUrl(url:string, visible = true) {
  const [value,setValue]=useState("");
  useEffect(()=>{
    if(!protectedMedia(url)){setValue(url);return;}
    if (!visible) return;
    let alive=true,objectUrl="";
    setValue("");
    void privateBlob(url).then(blob=>{if(alive){objectUrl=URL.createObjectURL(blob);setValue(objectUrl);}}).catch(()=>{if(alive)setValue("error:");});
    return()=>{alive=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[url, visible]);
  return value;
}
export function PrivateImage(props:ImgHTMLAttributes<HTMLImageElement>) {
  const ref = useRef<HTMLImageElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: "200px" });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const src=usePrivateUrl(props.src??"", visible);
  return <img {...props} ref={ref} src={src||undefined}/>;
}
export function PrivatePlayer({url,kind}:{url:string;kind:"video"|"audio"}) {
  const src=usePrivateUrl(url);const Tag=kind;
  return <Tag controls preload="metadata" src={src||undefined}/>;
}
export function PrivateDownload(props:AnchorHTMLAttributes<HTMLAnchorElement>) {
  const [error,setError]=useState("");
  return <><a {...props} onClick={e=>{
    if(!protectedMedia(props.href??""))return;
    e.preventDefault();setError("");
    void privateBlob(props.href!).then(blob=>{
      const url=URL.createObjectURL(blob);const a=document.createElement("a");
      a.href=url;a.download=String(props.download||"attachment");a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    }).catch(()=>setError("File unavailable. Please try again."));
  }}/>{error&&<span role="alert">{error}</span>}</>;
}
