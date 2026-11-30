import { test } from "node:test";
import assert from "node:assert/strict";
import { groupsWithPrevious, messageAttention } from "../messagePresentation";
import type { Message } from "../../shared/types";
const base: Message = {id:"incoming",sender:"peer",senderName:"You",body:"@Dhruv see this",timestamp:10000,outgoing:0,expires:null};
test("attention matches Signal aliases, never display names or arbitrary text",()=>{
  assert.equal(messageAttention(base,["self"]),null);
  assert.equal(messageAttention({...base,mentions:[{start:0,length:6,recipient:"ACI:SELF"}]},["self"]),"mention");
  assert.equal(messageAttention({...base,mentions:[{start:50,length:6,recipient:"self"}]},["self"]),null);
  assert.equal(messageAttention({...base,mentions:[{start:0,length:6,recipient:"someone-else",name:"Dhruv"}]},["self"]),null);
  assert.equal(messageAttention({...base,outgoing:1,mentions:[{start:0,length:6,recipient:"self"}]},["self"]),null);
});
test("reply attention uses author identity even for an unavailable original",()=>{
  const quote={id:null,author:"+10000000000",name:"You",body:"Original unavailable",timestamp:1};
  assert.equal(messageAttention({...base,quote},["+10000000000","self"]),"reply");
  assert.equal(messageAttention({...base,quote:{...quote,author:"peer"}},["self"]),null);
  assert.equal(messageAttention({...base,quote:{...quote,id:"sent",author:"unknown"}},[],new Set(["sent"])),"reply");
});
test("author runs break for replies, day boundaries and reversed time",()=>{
  assert.equal(groupsWithPrevious(base,{...base,timestamp:9000}),true);
  assert.equal(groupsWithPrevious({...base,quote:{id:null,author:"peer",name:"Peer",body:"",timestamp:1}},{...base,timestamp:9000}),false);
  assert.equal(groupsWithPrevious(base,{...base,timestamp:11000}),false);
  assert.equal(groupsWithPrevious(base,{...base,sender:"other"}),false);
});
