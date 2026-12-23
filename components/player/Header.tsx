"use client";

import type { ReactNode } from "react";
import { usePlayer } from "./store";
import { Avatar } from "./ui";

/** Bandeau bleu terrain, commun aux trois onglets */
export function Header({ title, eyebrow, children, side }: { title: string; eyebrow?: string; children?: ReactNode; side?: ReactNode }) {
  const { snap, open } = usePlayer();
  return (
    <header className="pj-head">
      <svg className="pj-head-lines" viewBox="0 0 400 220" preserveAspectRatio="xMaxYMin slice" aria-hidden="true">
        <path d="M120 -20 L60 240 M400 -20 L560 240 M262 -20 L250 240 M104 52 H470 M76 150 H520" fill="none" stroke="#fff" strokeWidth="2.5" />
      </svg>
      <div className="pj-head-top">
        {eyebrow && <p>{eyebrow}</p>}
        <span className="pj-head-side">
          {side}
          <button type="button" className="pj-me" onClick={() => open({ type: "me" })} aria-label="Mon profil">
            <Avatar name={snap.me.firstName} src={snap.me.avatar} size={42} tone="me" />
          </button>
        </span>
      </div>
      <h1>{title}</h1>
      {children}
    </header>
  );
}
