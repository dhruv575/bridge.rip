import { useEffect, useState, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { WorkspaceTools, type WorkspaceView } from "./WorkspaceTools";
const messages = [
  {id:"one",sender:"maya",senderName:"Maya Chen",body:"The prototype is ready for Thursday. The updated walkthrough and notes are in the shared folder.",groupName:"Bridge builders",groupId:"builders",timestamp:1794524400000,outgoing:0,expires:null},
  {id:"two",sender:"sam",senderName:"Sam Rivera",body:"I can take the first pass at onboarding. Let us know if you want to join the review.",groupName:"Design",groupId:"design",timestamp:1794524000000,outgoing:0,expires:null},
];
function Fixture({ children }: { children: ReactNode }) {
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    const original=window.fetch;
    window.fetch=async(input,init)=>{
      const path=String(input);
      if(!path.startsWith('/api/')) return original(input,init);
      const value=path.startsWith('/api/vault/revision')?{id:'storybook',revision:'1'}
        :path.startsWith('/api/vault/messages')?{messages,next:null}
        :path.startsWith('/api/pairing')?{code:'AB12-CD34-EF56',expires:Date.now()+300000}
        :path.startsWith('/api/people')?[{id:'maya',name:'Maya Chen',channels:[{name:'Bridge builders'},{name:'Design'}],messages:128},{id:'sam',name:'Sam Rivera',channels:[{name:'Design'}],messages:84},{id:'alex',name:'Alex Morgan',channels:[{name:'Bridge builders'}],messages:56}]
        :path.startsWith('/api/saved')?[{...messages[0],state:'waiting',note:'Review the prototype',due:null}]
        :path.startsWith('/api/library')?{total:1,hasMore:false,items:[{id:'link',kind:'links',title:'Prototype walkthrough',url:'https://example.com/prototype',description:'A first look at the new onboarding experience.',sources:[messages[0]],count:2}]}
        :path.startsWith('/api/mcp/tokens')?[]:{messages,total:2,hasMore:false,through:1794524400000};
      return new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}});
    };setReady(true);return()=>{window.fetch=original;};
  },[]);
  return ready?children:null;
}
function Screen({view}:{view:WorkspaceView}) {
  const [query,setQuery]=useState('');
  return <Fixture><WorkspaceTools view={view} query={query} onQuery={setQuery} onClose={()=>{}} onJump={()=>{}} onDM={()=>{}} personId="" onPerson={()=>{}} groups={[]} /></Fixture>;
}
const meta={title:'Bridge/Workspace pages',component:Screen} satisfies Meta<typeof Screen>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Search:Story={args:{view:'search'}};
export const People:Story={args:{view:'people'}};
export const CatchUp:Story={args:{view:'catch-up'}};
export const FollowUps:Story={args:{view:'saved'}};
export const Library:Story={args:{view:'library'}};
export const Settings:Story={args:{view:'settings'}};
