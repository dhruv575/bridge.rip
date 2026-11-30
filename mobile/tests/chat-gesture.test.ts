import {test} from "node:test";
import assert from "node:assert/strict";
import {isAvatarTouch,CHAT_NAVIGATION_LANE} from "../chatGestureLayout";
test("only the circular avatar owns reply touches inside the existing column",()=>{
 const avatar={pageX:12,pageY:140,width:34,height:34};
 assert.equal(CHAT_NAVIGATION_LANE,56);
 assert.equal(isAvatarTouch(29,157,avatar),true);
 assert.equal(isAvatarTouch(12,140,avatar),false);
 assert.equal(isAvatarTouch(29,190,avatar),false);
 assert.equal(isAvatarTouch(6,157,avatar),false);
 assert.equal(isAvatarTouch(29,157,null),false);
 assert.equal(isAvatarTouch(29,57,{...avatar,pageY:40}),true);
});
