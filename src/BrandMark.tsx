import {brandPath} from "./brand";
export function BrandMark({size=32}:{size?:number}) {return <svg width={size} height={size} viewBox="0 0 100 100" fill="currentColor" aria-label="Bridge"><path d={brandPath}/></svg>;}
