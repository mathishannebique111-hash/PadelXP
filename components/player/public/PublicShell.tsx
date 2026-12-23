"use client";

import type { ReactNode } from "react";
import HideSplashScreen from "@/components/HideSplashScreen";
import "../player.css";

/** Cadre des pages ouvertes depuis un lien partagé : elles doivent être claires en deux secondes, sans compte */
export function PublicShell({ fonts, eyebrow, title, note, children }: { fonts: string; eyebrow: string; title: string; note?: string; children: ReactNode }) {
  return (
    <div className={`pj is-page ${fonts}`} data-chrome="#0e52c2">
      <HideSplashScreen />
      <header className="pj-head">
        <svg className="pj-head-lines" viewBox="0 0 400 220" preserveAspectRatio="xMaxYMin slice" aria-hidden="true">
          <path d="M120 -20 L60 240 M400 -20 L560 240 M262 -20 L250 240 M104 52 H470 M76 150 H520" fill="none" stroke="#fff" strokeWidth="2.5" />
        </svg>
        <div className="pj-head-top">
          <p>{eyebrow}</p>
          {/* Chargement complet voulu : le serveur choisit entre l'app, l'installation et le site */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="pj-brand" href="/">PadelXP</a>
        </div>
        <h1>{title}</h1>
        {note && <p className="pj-head-note">{note}</p>}
      </header>
      <main className="pj-body">{children}</main>
    </div>
  );
}

/** Invitation à installer l'app, toujours après que la personne a fait ce pour quoi elle est venue */
export function GetApp({ from, title, text, label = "Installer l'app gratuite" }: { from: string; title: string; text: string; label?: string }) {
  return (
    <section className="pj-getapp">
      <h2>{title}</h2>
      <p>{text}</p>
      <a className="pj-btn pj-btn-ball is-wide" href={`/download?de=${from}`}><span className="pj-btn-in">{label}</span></a>
    </section>
  );
}
