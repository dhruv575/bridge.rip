import {parsePairingCode} from "../shared/pairingCode";
import {useState} from "react";
import {Button} from "@bridge/ui/Button";
import {TextField} from "@bridge/ui/Field";
import {rawApi} from "./api";
import {publicKey,unwrapSecret} from "../shared/vaultCrypto";
import {saveWebSecret} from "./webVault";
export function PairExisting({onCancel}:{onCancel:()=>void}){
 const [code,setCode]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 return <form className="pair-existing" onSubmit={async e=>{e.preventDefault();setBusy(true);setError("");try{
  const {code:pairCode,transferKey:key}=parsePairingCode(code);
  const result=await rawApi<any>("/pairing/redeem",{code:pairCode,consent:true,browser:true});
  const secret=unwrapSecret(result.wrappedKey,key);if(publicKey(secret)!==result.vaultKey)throw Error("The history key does not match this account.");
  await saveWebSecret(result.id,secret);location.reload();
 }catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>
 <p>On your other device, open Bridge and go to:</p>
 <div className="pairing-location">Settings <span aria-hidden="true">&#8250;</span> Connect your phone</div>
 <TextField appearance="boxInset" label="Pairing code" placeholder="Paste your code" value={code} onChange={e=>setCode(e.target.value)} autoComplete="off" spellCheck={false}/>
 {error&&<p role="alert">{error}</p>}
 <Button type="submit" disabled={busy||!code.includes(".")}>{busy?"Connecting...":"Continue"}</Button>
 </form>;
}
