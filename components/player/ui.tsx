"use client";

import { ArrowLeft, X } from "lucide-react";
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { whatsappUrl } from "@/lib/player/rules";

type Tone = "ball" | "court" | "line" | "soft" | "whatsapp" | "danger";

export function Button({ tone = "court", busy, wide, small, children, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; busy?: boolean; wide?: boolean; small?: boolean }) {
  return (
    <button type="button" {...props} disabled={props.disabled || busy} aria-busy={busy || undefined} className={`pj-btn pj-btn-${tone} ${wide ? "is-wide" : ""} ${small ? "is-small" : ""} ${className}`}>
      <span className={busy ? "pj-hidden" : "pj-btn-in"}>{children}</span>
      {busy && <span className="pj-spin" aria-label="Envoi en cours" />}
    </button>
  );
}

export function WhatsAppLink({ text, children, wide = true }: { text: string; children: ReactNode; wide?: boolean }) {
  return (
    <a className={`pj-btn pj-btn-whatsapp ${wide ? "is-wide" : ""}`} href={whatsappUrl(text)} target="_blank" rel="noopener noreferrer">
      <span className="pj-btn-in">
        <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.6-6.1c-.3-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.6.8-.8 1-.3.2-.5 0a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3a.4.4 0 0 0 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.1.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.6-.3Z" /></svg>
        {children}
      </span>
    </a>
  );
}

export function Avatar({ name, src, size = 40, tone }: { name: string; src?: string | null; size?: number; tone?: "me" | "ghost" }) {
  return (
    <span className={`pj-avatar ${tone ? `is-${tone}` : ""}`} style={{ width: size, height: size, fontSize: size * 0.46 }} aria-hidden="true">
      {src ? (
        // Photos de profil hébergées sur Supabase, déjà réduites à l'envoi
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" decoding="async" />
      ) : (
        name.trim()[0]?.toUpperCase() ?? "?"
      )}
    </span>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string }) {
  return (
    <div className="pj-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Chip({ on, onClick, children, disabled }: { on?: boolean; onClick?: () => void; children: ReactNode; disabled?: boolean }) {
  return <button type="button" className="pj-chip" aria-pressed={!!on} onClick={onClick} disabled={disabled}>{children}</button>;
}

/** Écran qui monte par-dessus les onglets. Le bouton retour du téléphone le ferme. */
export function Sheet({ title, onClose, closing, nested, children, footer, tone = "paper" }: { title: string; onClose: () => void; closing?: boolean; nested?: boolean; children: ReactNode; footer?: ReactNode; tone?: "paper" | "court" }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !closing && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, closing]);
  return (
    <div className={`pj-sheet is-${tone} ${closing ? "is-closing" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="pj-sheet-head">
        <button type="button" className="pj-icon" onClick={onClose} aria-label={nested ? "Retour" : "Fermer"}>{nested ? <ArrowLeft size={24} /> : <X size={24} />}</button>
        <h2 ref={heading} tabIndex={-1}>{title}</h2>
      </div>
      <div className="pj-sheet-body">{children}</div>
      {footer && <div className="pj-sheet-foot">{footer}</div>}
    </div>
  );
}

export function Form({ results, size = 11 }: { results: boolean[]; size?: number }) {
  if (!results.length) return null;
  return (
    <span className="pj-form" role="img" aria-label={`Derniers matchs : ${results.map((r) => (r ? "gagné" : "perdu")).join(", ")}`}>
      {results.map((r, i) => <i key={i} className={r ? "won" : "lost"} style={{ width: size, height: size }} />)}
    </span>
  );
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
export const levelText = (level: number | null) => (level === null ? "–" : level.toFixed(2).replace(".", ","));
