"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check, Files, Search, ArrowLeft } from "lucide-react";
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
  return <main className="login-page">
    <section className="login-story">
      <Link href="/demo" className="brand"><span className="brand-mark"><Files size={16}/></span><span className="brand-name">DocPilot<span> AI</span></span></Link>
      <div className="story-body">
        <h1>Od pytania do właściwej strony w dokumentacji.</h1>
        <p>Kody błędów, parametry i procedury z instrukcji Twojej firmy. Każdy wynik prowadzi do strony w oryginalnym pliku.</p>
        {/* A result from the demo's fictional manual, as the app shows it: the same text and page. */}
        <div className="login-preview" aria-hidden="true">
          <div className="preview-query"><Search size={16}/>Co oznacza błąd F12?<small>Przykład z demo</small></div>
          <div className="preview-result">
            <div className="preview-head"><span className="file-icon pdf"><span>PDF</span></span><span className="preview-name">Instrukcja_DEMO-S100.pdf</span><strong>s. 138</strong><span>v2.1</span></div>
            <p><mark>F0012</mark> Przekroczenie prądu podczas przyspieszania. Najczęstsza przyczyna w materiale demo to zbyt krótki czas ACC (parametr P1120, rozdział 7.2).</p>
          </div>
        </div>
        <ul className="story-facts"><li><Check size={16}/>Wynik zawsze ze stroną i wersją dokumentu</li><li><Check size={16}/>Pliki widoczne tylko dla Twojej organizacji</li></ul>
      </div>
      <small>Stworzony z myślą o zespołach przemysłowych.</small>
    </section>
    <section className="login-form-wrap">
      <Link className="back-link" href="/demo"><ArrowLeft size={16}/> Wróć do demonstracji</Link>
      <form className="login-form" onSubmit={submit}>
        <h2>{signup ? "Utwórz swoje konto" : "Witaj ponownie"}</h2>
        <p>{signup ? "Zacznij od konta. Organizację utworzysz w kolejnym kroku." : "Zaloguj się do firmowej bazy wiedzy."}</p>
        {!configured && <div className="notice">Tryb firmowy czeka na konfigurację Supabase. Teraz możesz sprawdzić <Link href="/demo">interaktywne demo</Link>.</div>}
        <label>E-mail służbowy<input name="email" type="email" autoComplete="email" placeholder="anna@twojafirma.pl" required disabled={!configured}/></label>
        <label>Hasło<input name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} minLength={12} maxLength={128} placeholder="Minimum 12 znaków" required disabled={!configured}/></label>
        <button className="primary" disabled={busy || !configured}>{busy ? "Łączenie…" : signup ? "Utwórz konto" : "Zaloguj się"}<ArrowRight size={16}/></button>
        <p role="status" className="form-message">{message}</p>
        <button type="button" className="text-button" onClick={() => { setSignup(!signup); setMessage(""); }}>{signup ? "Masz już konto? Zaloguj się" : "Pierwsza wizyta? Utwórz konto"}</button>
      </form>
    </section>
  </main>;
}
