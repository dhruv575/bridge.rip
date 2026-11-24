import {memo,useMemo,useRef,type ComponentProps} from "react";
import {MessageActions,QuotedMessage} from "./MessageActions";
import {RichText,LinkPreviews} from "./RichMessage";
import {MessageMedia} from "./Media";
import {Icon} from "./Icons";
type Props=ComponentProps<typeof MessageActions>&{onJump?:(id:string)=>void;onPerson?:(id:string)=>void};
const Content=memo(function Content({message:m,onJump,onPerson,...actions}:Props){
 return <><QuotedMessage message={m} onJump={onJump}/>
  {m.body&&!(m.files?.length&&m.body==="[Attachment in Signal Desktop]")&&<RichText message={m} onPerson={onPerson}/>}
  <LinkPreviews message={m}/><MessageMedia message={m}/>
  <time className="bubble-time">{new Date(m.timestamp).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}{m.expires&&<Icon name="clock" aria-label="Disappearing message"/>}</time>
  <MessageActions message={m} {...actions}/></>;
});
// Typing must not reparse every visible message or rebuild every media tree.
// Stable dispatchers read current callbacks, so memoization never freezes state.
export function ChatMessageContent(props:Props){
 const current=useRef(props);current.current=props;
 const handlers=useMemo(()=>({
  onJump:(id:string)=>current.current.onJump?.(id),onPerson:(id:string)=>current.current.onPerson?.(id),
  onReply:(...args:Parameters<NonNullable<Props["onReply"]>>)=>current.current.onReply?.(...args),
  onReact:(...args:Parameters<NonNullable<Props["onReact"]>>)=>current.current.onReact?.(...args)??Promise.resolve(),
  onSave:(...args:Parameters<NonNullable<Props["onSave"]>>)=>current.current.onSave?.(...args)??Promise.resolve(),
 }),[]);
 return <Content {...props} {...handlers} onReply={props.onReply?handlers.onReply:undefined} onReact={props.onReact?handlers.onReact:undefined} onSave={props.onSave?handlers.onSave:undefined}/>;
}
