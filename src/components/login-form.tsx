"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Files, ShieldCheck, ArrowLeft } from "lucide-react";
export function LoginForm({ configured }: { configured: boolean }) {
  const [signup, setSignup] = useState(false); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMessage("");
    const data = new FormData(e.currentTarget);
    try {
      const r = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: signup ? "signup" : "login", email: data.get("email"), password: data.get("password") }) });
      const result = await r.json(); if (!r.ok) throw new Error(result.error);
      if (result.confirmation) setMessage("Sprawdź skrzynkę e-mail i potwierdź konto. Jeśli konto już istnieje, przejdź do logowania.");
      else window.location.assign("/app");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Nie udało się połączyć."); } finally { setBusy(false); }
  }
  return <main className="login-page"><section className="login-story"><Link href="/demo" className="brand"><span className="brand-mark"><Files size={23}/></span>DocPilot<span className="ai-label">AI</span></Link><div><span className="eyebrow">TWOJA DOKUMENTACJA. W JEDNYM MIEJSCU.</span><h1>Mniej szukania.<br/>Więcej pewności.</h1><p>Wiedza Twojej firmy jest już w dokumentach.<br/>Pomagamy dotrzeć do właściwego fragmentu.</p><div className="story-note"><ShieldCheck/> Prywatna przestrzeń Twojej organizacji</div></div><small>Stworzony z myślą o zespołach przemysłowych.</small></section><section className="login-form-wrap"><Link className="back-link" href="/demo"><ArrowLeft size={16}/> Wróć do demonstracji</Link><form className="login-form" onSubmit={submit}><span className="eyebrow">DOCPILOT AI</span><h2>{signup ? "Utwórz swoje konto" : "Witaj ponownie"}</h2><p>{signup ? "Zacznij od konta. Organizację utworzysz w kolejnym kroku." : "Zaloguj się do firmowej bazy wiedzy."}</p>{!configured && <div className="notice">Tryb firmowy czeka na konfigurację Supabase. Teraz możesz sprawdzić <Link href="/demo">interaktywne demo</Link>.</div>}<label>E-mail służbowy<input name="email" type="email" autoComplete="email" placeholder="anna@twojafirma.pl" required disabled={!configured}/></label><label>Hasło<input name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} minLength={12} maxLength={128} placeholder="Minimum 12 znaków" required disabled={!configured}/></label><button className="primary" disabled={busy || !configured}>{busy ? "Łączenie…" : signup ? "Utwórz konto" : "Zaloguj się"}<ArrowRight size={17}/></button><p role="status" className="form-message">{message}</p><button type="button" className="text-button" onClick={() => { setSignup(!signup); setMessage(""); }}>{signup ? "Masz już konto? Zaloguj się" : "Pierwsza wizyta? Utwórz konto"}</button></form></section></main>;
}
