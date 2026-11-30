// Existing 3-point row border + 53-point avatar gutter; no extra layout space.
export const CHAT_NAVIGATION_LANE = 56;
export function isAvatarTouch(x:number,y:number,rect:{pageX:number;pageY:number;width:number;height:number}|null){
 "worklet";
 if(!rect||rect.width<=0||rect.height<=0)return false;
 const rx=rect.width/2,ry=rect.height/2;
 return ((x-rect.pageX-rx)/rx)**2+((y-rect.pageY-ry)/ry)**2<=1;
}
