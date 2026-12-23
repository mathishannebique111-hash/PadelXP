"use client";

import { useMemo, useState } from "react";
import { dayLabel, viewMatch } from "@/lib/player/rules";
import { usePlayer } from "./store";
import { levelText } from "./ui";

const W = 320;
const H = 96;
const PAD = { left: 6, right: 12, top: 14, bottom: 10 };

/** Évolution du niveau sur les derniers matchs confirmés. Glisser le doigt donne la valeur de chaque match. */
export function LevelCurve() {
  const { snap } = usePlayer();
  const [at, setAt] = useState<number | null>(null);

  const points = useMemo(() => {
    const played = snap.matches
      .filter((m) => m.status === "confirmed")
      .map((m) => ({ date: m.playedAt, me: viewMatch(m, snap.me.key)?.me }))
      .filter((p) => p.me?.levelAfter != null)
      .map((p) => ({ date: p.date, level: p.me!.levelAfter!, delta: p.me!.delta ?? 0 }))
      .reverse();
    // Le premier point est le niveau d'avant le premier match affiché
    return played.length ? [{ date: "", level: played[0].level - played[0].delta }, ...played] : [];
  }, [snap]);
  if (points.length < 4) return null;

  const values = points.map((p) => p.level);
  const [min, max] = [Math.min(...values), Math.max(...values)];
  const span = Math.max(max - min, 0.2);
  const x = (i: number) => PAD.left + (i * (W - PAD.left - PAD.right)) / (points.length - 1);
  const y = (v: number) => PAD.top + (1 - (v - min + (span - (max - min)) / 2) / span) * (H - PAD.top - PAD.bottom);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.level).toFixed(1)}`).join("");
  const shown = at ?? points.length - 1;
  const change = values[values.length - 1] - values[0];

  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const ratio = ((e.clientX - box.left) / box.width) * W;
    setAt(Math.max(0, Math.min(points.length - 1, Math.round(((ratio - PAD.left) / (W - PAD.left - PAD.right)) * (points.length - 1)))));
  };

  return (
    <figure className="pj-curve">
      <figcaption>
        {at === null
          ? <>{change > 0 ? "+" : change < 0 ? "−" : "±"}{levelText(Math.abs(change))} en {points.length - 1} matchs</>
          : <><b>{levelText(points[at].level)}</b> {points[at].date ? dayLabel(points[at].date) : "au départ"}</>}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Niveau de ${levelText(values[0])} à ${levelText(values[values.length - 1])} en ${points.length - 1} matchs`} onPointerDown={move} onPointerMove={move} onPointerLeave={() => setAt(null)} onPointerUp={() => setAt(null)} onPointerCancel={() => setAt(null)}>
        <line x1={PAD.left} x2={W - PAD.right} y1={H - PAD.bottom + 6} y2={H - PAD.bottom + 6} stroke="var(--line)" />
        <path d={`${line}L${x(points.length - 1)} ${H - PAD.bottom + 6}L${x(0)} ${H - PAD.bottom + 6}Z`} fill="var(--court)" fillOpacity="0.1" />
        {at !== null && <line x1={x(at)} x2={x(at)} y1={4} y2={H - PAD.bottom + 6} stroke="var(--muted)" strokeWidth="1" />}
        <path d={line} fill="none" stroke="var(--court)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <circle cx={x(shown)} cy={y(points[shown].level)} r="5" fill="var(--court)" stroke="var(--paper)" strokeWidth="2" />
      </svg>
    </figure>
  );
}
