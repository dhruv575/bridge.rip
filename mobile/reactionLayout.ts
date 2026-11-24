export type ReactionRect={x:number;y:number;width:number;height:number};
export function reactionLayout(rect:ReactionRect,width:number,height:number,safeTop:number,safeBottom:number) {
 const barHeight=60,gap=12,edge=12;
 const topLimit=safeTop+edge,bottomLimit=height-safeBottom-edge;
 const above=rect.y-gap-barHeight,below=rect.y+rect.height+gap;
 const barTop=above>=topLimit?above:below+barHeight<=bottomLimit?below:Math.max(topLimit,bottomLimit-barHeight);
 const focus={x:Math.max(0,rect.x-3),y:Math.max(0,rect.y-3),width:Math.min(width,rect.width+6),height:Math.max(0,Math.min(height,rect.y+rect.height+3)-Math.max(0,rect.y-3))};
 const peopleHeight=128;
 const peopleTop=barTop-peopleHeight>=topLimit?topLimit:Math.min(bottomLimit-peopleHeight,barTop+barHeight+16);
 return {barTop,barHeight,peopleTop,focus};
}
