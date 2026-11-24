import {test} from "node:test";
import assert from "node:assert/strict";
import {reactionLayout} from "../reactionLayout";
test("reaction strip follows the selected message instead of reserving a closed action menu",()=>{
 const r=reactionLayout({x:48,y:650,width:290,height:76},393,852,59,34);
 assert.equal(r.barTop,578);
 assert.equal(r.barTop+r.barHeight+12,650);
 assert.ok(r.focus.y<=650&&r.focus.y+r.focus.height>=726);
});
test("reaction controls stay in the viewport on small screens and near the top",()=>{
 for(const [width,height] of [[320,568],[393,852],[430,932]]){
  for(const y of [40,100,height-100]){
   const r=reactionLayout({x:20,y,width:width-40,height:60},width,height,24,20);
   assert.ok(r.barTop>=36);
   assert.ok(r.barTop+r.barHeight<=height-32);
   assert.ok(r.peopleTop>=36);
   assert.ok(r.peopleTop+128<=height-32);
   assert.ok(r.peopleTop+128<=r.barTop || r.peopleTop>=r.barTop+r.barHeight+16);
  }
 }
});
