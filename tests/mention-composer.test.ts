import {test} from "node:test";
import assert from "node:assert/strict";
import {mentionAt,editMentions} from "../shared/mentionRanges";
test("mention triggers follow cursor boundaries and preserve Signal UTF-16 ranges",()=>{
 assert.deepEqual(mentionAt("hey @al later",7),{start:4,end:7,query:"al"});
 assert.equal(mentionAt("a@b.com",7),null);
 assert.equal(mentionAt("@al",0,3),null);
 assert.equal(mentionAt("@Alex ",6),null);
 assert.deepEqual(mentionAt("?? @",4),{start:3,end:4,query:""});
 const existing=[{start:0,length:4,recipient:"id"}];
 assert.deepEqual(editMentions("@Ann hi @b","@Ann hi @Bob ",existing),existing);
 assert.deepEqual(editMentions("@Ann","@An",existing),[]);
});
