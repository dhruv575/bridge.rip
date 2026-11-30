import { useState } from "react";
import { Button } from "@bridge/ui/Button";
import { TextField } from "@bridge/ui/Field";
import { currentVaultSecret, saveWebSecret } from "./webVault";
import { publicKey } from "../shared/vaultCrypto";

export function VaultUnlock({ id, expected }: { id:string; expected:string }) {
  const [key,setKey] = useState(""), [error,setError] = useState("");
  return <section className="settings-section"><h2>Unlock your history</h2>
    <p>Enter the recovery key saved from a connected Bridge device. The key stays on this device.</p>
    <TextField label="Recovery key" type="password" value={key} onChange={e=>setKey(e.target.value)} autoComplete="off" />
    {error && <p role="alert">{error}</p>}
    <Button onClick={()=>void (async()=>{try { if(publicKey(key.trim())!==expected) throw Error("That key does not match this account"); await saveWebSecret(id,key.trim()); location.reload(); } catch(e) {setError((e as Error).message);} })()}>Unlock history</Button>
  </section>;
}
export function VaultRecovery() {
  const [key,setKey] = useState(""),[error,setError]=useState("");
  return <section className="settings-section">
    <p>Save this key in a password manager. Without it or a connected device, your history cannot be recovered.</p>
    <Button variant="secondary" size="compact" onClick={()=>{try {setKey(key ? "" : currentVaultSecret());}catch(e){setError((e as Error).message);}}}>{key ? "Hide recovery key" : "Show recovery key"}</Button>
    {error&&<p role="alert">{error}</p>}
    {key && <p><code style={{overflowWrap:"anywhere",userSelect:"all"}}>{key}</code></p>}
  </section>;
}
