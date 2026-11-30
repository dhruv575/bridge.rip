import { useEffect, useState } from "react";
import { Button } from "@bridge/ui/Button";
import QRCode from "qrcode";
import { pairingQrPayload } from "../shared/pairingCode";
import { api } from "./api";
import { makeSecret, wrapSecret } from "../shared/vaultCrypto";
import { currentVaultSecret } from "./webVault";

export function PairPhone() {
  const [pair, setPair] = useState<{ code: string; expires: number } | null>(null);
  const [qr, setQr] = useState<{code:string; image:string} | null>(null);
  useEffect(() => {
    let cancelled = false; setQr(null);
    if (pair) void QRCode.toDataURL(pairingQrPayload(pair.code), {width:280,margin:4,errorCorrectionLevel:"M"}).then(image => {if(!cancelled)setQr({code:pair.code,image});}).catch(() => {if(!cancelled)setError("Could not generate the QR code. Copy the code instead.");});
    return () => {cancelled=true;};
  }, [pair]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!pair) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [pair]);
  async function change(cancel = false) {
    setBusy(true);
    setError("");
    try {
      const transferKey = cancel ? "" : makeSecret();
      const result = await api("/pairing", cancel ? {} : { wrappedKey:wrapSecret(currentVaultSecret(),transferKey) }, cancel ? "DELETE" : "POST");
      setNow(Date.now());
      setPair(cancel ? null : {...result,code:result.code+"."+transferKey});
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  const active = pair && pair.expires > now;
  return <section className="settings-section">
    <p>On your phone, choose Already use Bridge?, then Scan QR code. Scan this code with Bridge, not Signal.</p>
    {active && qr?.code === pair.code && <div className="pairing-qr"><img src={qr.image} width={240} height={240} alt="Scan to connect your Bridge account" /></div>}
    {active && <p>Expires in {Math.floor(Math.ceil((pair.expires - now) / 1000) / 60)}:{String(Math.ceil((pair.expires - now) / 1000) % 60).padStart(2,"0")}. Use once, on your own phone.</p>}
    {pair && !active && <p role="status">Code expired. Generate a new code.</p>}
    <div className="pairing-actions">
    {active && <Button variant="secondary" size="compact" onClick={()=>void navigator.clipboard.writeText(pair.code).catch(()=>setError("Open Show code and copy it manually."))}>Copy pairing code</Button>}
    <Button variant="secondary" size="compact" disabled={busy} onClick={() => void change()}>{busy ? "Please wait…" : active ? "Generate new code" : "Generate pairing code"}</Button>
    {active && <Button variant="secondary" size="compact" disabled={busy} onClick={() => void change(true)}>Cancel code</Button>}
    </div>
    {active && <details className="pairing-fallback"><summary>Show code</summary><code className="pairing-code">{pair.code}</code></details>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
