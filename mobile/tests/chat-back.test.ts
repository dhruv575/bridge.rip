import {test} from "node:test";
import assert from "node:assert/strict";
import {shouldNavigateBack} from "../chatBackPolicy";
test("chat back requires an intentional left swipe and ignores canceled gestures",()=>{
 assert.equal(shouldNavigateBack(false,-90,0),true);
 assert.equal(shouldNavigateBack(false,-40,-800),true);
 assert.equal(shouldNavigateBack(false,-20,-900),false);
 assert.equal(shouldNavigateBack(false,90,800),false);
 assert.equal(shouldNavigateBack(true,-100,-900),false);
});
