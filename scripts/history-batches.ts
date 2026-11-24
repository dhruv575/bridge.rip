// Keep complete messages together and leave headroom under the API's 2.5 MB limit.
export function* historyBatches(history:{account:string;contacts:any[];messages:any[]}) {
  let offset=0;
  while(offset<history.messages.length) {
    const contacts=offset===0?history.contacts.slice(0,1000):[];
    const messages:any[]=[];
    let bytes=Buffer.byteLength(JSON.stringify({account:history.account,contacts,messages}));
    while(offset<history.messages.length&&messages.length<50) {
      const message=history.messages[offset],size=Buffer.byteLength(JSON.stringify(message))+1;
      if(bytes+size>2_000_000&&messages.length)break;
      if(bytes+size>2_000_000)throw Error("History message exceeds upload limit");
      messages.push(message);bytes+=size;offset++;
    }
    yield {processed:offset,batch:{account:history.account,contacts,messages}};
  }
}
