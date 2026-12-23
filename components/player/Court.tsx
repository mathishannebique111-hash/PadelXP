"use client";

import { useEffect, useId, useImperativeHandle, useRef, type ReactNode, type Ref } from "react";
import { makeCamera, poly, type Camera, type Point } from "@/lib/player/court";

function Line({ cam, a, b, w = 1.6, o = 0.95 }: { cam: Camera; a: readonly [number, number, number?]; b: readonly [number, number, number?]; w?: number; o?: number }) {
  const [x1, y1] = cam.project(...a);
  const [x2, y2] = cam.project(...b);
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#fff" strokeWidth={w} strokeOpacity={o} strokeLinecap="round" />;
}

/** Sol, lignes et vitres du fond. Le filet est dessiné à part, pour passer devant les adversaires. */
function Ground({ cam }: { cam: Camera }) {
  const posts = [2, 4, 6, 8];
  return (
    <g>
      <polygon points={poly(cam, [[0, 0, 0], [10, 0, 0], [10, 20, 0], [0, 20, 0]])} fill="var(--pj-turf, #1a62dd)" />
      <polygon points={poly(cam, [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]])} fill="#fff" fillOpacity={0.05} />
      <Line cam={cam} a={[0, 3.05]} b={[10, 3.05]} />
      <Line cam={cam} a={[0, 16.95]} b={[10, 16.95]} w={1.2} />
      <Line cam={cam} a={[5, 3.05]} b={[5, 16.95]} w={1.3} />
      {/* Vitres du fond et des côtés, chez eux */}
      <polygon points={poly(cam, [[0, 20, 0], [10, 20, 0], [10, 20, 3], [0, 20, 3]])} fill="#cfe4ff" fillOpacity={0.24} stroke="#fff" strokeOpacity={0.6} />
      {posts.map((x) => <Line key={x} cam={cam} a={[x, 20, 0]} b={[x, 20, 3]} w={0.8} o={0.45} />)}
      {[0, 10].map((x) => (
        <g key={x}>
          <polygon points={poly(cam, [[x, 16, 0], [x, 20, 0], [x, 20, 3], [x, 16, 3]])} fill="#cfe4ff" fillOpacity={0.16} stroke="#fff" strokeOpacity={0.45} />
          <polygon points={poly(cam, [[x, 0, 0], [x, 16, 0], [x, 16, 0.5], [x, 0, 0.5]])} fill="#fff" fillOpacity={0.1} />
          <Line cam={cam} a={[x, 0]} b={[x, 16]} w={1.2} o={0.6} />
        </g>
      ))}
      <Line cam={cam} a={[0, 0]} b={[10, 0]} w={2} o={0.75} />
    </g>
  );
}

function Net({ cam, id }: { cam: Camera; id: string }) {
  return (
    <g>
      <pattern id={id} width="5" height="5" patternUnits="userSpaceOnUse">
        <path d="M5 0H0V5" fill="none" stroke="#fff" strokeOpacity="0.4" strokeWidth="0.7" />
      </pattern>
      <polygon points={poly(cam, [[0, 10, 0], [10, 10, 0], [10, 10, 0.92], [0, 10, 0.92]])} fill="#06204d" fillOpacity={0.28} />
      <polygon points={poly(cam, [[0, 10, 0], [10, 10, 0], [10, 10, 0.92], [0, 10, 0.92]])} fill={`url(#${id})`} />
      <Line cam={cam} a={[0, 10, 0.94]} b={[10, 10, 0.94]} w={2.6} o={1} />
    </g>
  );
}

export function CourtScene({ cam, behindNet, children, label }: { cam: Camera; behindNet?: ReactNode; children?: ReactNode; label: string }) {
  const id = useId();
  return (
    <svg viewBox={`0 0 ${cam.width} ${cam.height}`} role="img" aria-label={label} className="pj-court">
      <Ground cam={cam} />
      {behindNet}
      <Net cam={cam} id={id} />
      {children}
    </svg>
  );
}

// ------------------------------------------------------------
// Situation animée
// ------------------------------------------------------------
const FIELD = makeCamera(15.5);
const COLORS = { me: "var(--ball)", mate: "#ffffff", them: "#ff7452" } as const;

function Pawn({ at, color, label, ref }: { at: Point; color: string; label?: string; ref?: Ref<SVGGElement> }) {
  const [x, y, s] = FIELD.project(at[0], at[1]);
  return (
    <g ref={ref} transform={`translate(${x} ${y}) scale(${s / 24})`} className="pj-pawn">
      <ellipse cx="0" cy="0" rx="12" ry="4.6" fill="#04183c" fillOpacity="0.35" />
      <path d="M-9.5 -4 C-10.5 -20 -8 -27 0 -27 C8 -27 10.5 -20 9.5 -4 C6 -1 -6 -1 -9.5 -4Z" fill={color} />
      <path d="M2 -26.6 C8.6 -26 10.4 -19 9.5 -4 C7.6 -2.4 5 -1.8 2 -1.6Z" fill="#04183c" fillOpacity="0.14" />
      <circle cx="0" cy="-34" r="6.4" fill={color} stroke="#04183c" strokeOpacity="0.12" />
      {label && (
        <g>
          <rect x="-16" y="4" width="32" height="16" rx="8" fill="#0b1b33" />
          <text x="0" y="15.4" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff" style={{ fontFamily: "var(--pj-body)" }}>{label}</text>
        </g>
      )}
    </g>
  );
}

type Shot = { ball?: Point[]; high?: boolean; move?: Point };
export type CourtHandle = { play: (shot: Shot, tone: "neutral" | "good" | "bad") => Promise<void>; reset: () => void };

const onGlass = ([x, y]: Point) => y < 0.35 || y > 19.65 || x < 0.25 || x > 9.75;

/** Trajectoire en 3D : un arc par rebond, le plus long monte haut quand c'est un lob */
function flight(from: Point, shot: Shot): [number, number, number][] {
  const stops = [from, ...(shot.ball ?? [])];
  const lengths = stops.slice(1).map((p, i) => Math.hypot(p[0] - stops[i][0], p[1] - stops[i][1]));
  const longest = lengths.indexOf(Math.max(...lengths));
  const out: [number, number, number][] = [];
  for (let i = 0; i < lengths.length; i++) {
    const [a, b] = [stops[i], stops[i + 1]];
    const z0 = i === 0 ? 0.9 : onGlass(a) ? 1.1 : 0.05;
    const z1 = onGlass(b) ? 1.1 : 0.05;
    const crosses = (a[1] - 10) * (b[1] - 10) < 0;
    const peak = shot.high && i === longest ? 5.4 : Math.max(crosses ? 1.1 : 0.35, lengths[i] * 0.05);
    const n = Math.max(8, Math.round(lengths[i] * 2.4));
    for (let k = i ? 1 : 0; k <= n; k++) {
      const t = k / n;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z0 + (z1 - z0) * t + 4 * peak * t * (1 - t)]);
    }
  }
  return out;
}

const TONES = { neutral: "#ffffff", good: "var(--ball)", bad: "#ff7452" } as const;

export function SituationCourt({ me, mate, opponents, ball, label, ref }: { me: Point; mate: Point; opponents: readonly [Point, Point]; ball: Point; label: string; ref?: Ref<CourtHandle> }) {
  const ballRef = useRef<SVGGElement>(null);
  const shadowRef = useRef<SVGEllipseElement>(null);
  const trailRef = useRef<SVGPathElement>(null);
  const ringRef = useRef<SVGEllipseElement>(null);
  const meRef = useRef<SVGGElement>(null);
  const frame = useRef(0);

  const placeBall = (x: number, y: number, z: number) => {
    const [px, py, s] = FIELD.project(x, y, z);
    const [gx, gy] = FIELD.project(x, y);
    ballRef.current?.setAttribute("transform", `translate(${px.toFixed(1)} ${py.toFixed(1)}) scale(${(s / 24).toFixed(3)})`);
    shadowRef.current?.setAttribute("cx", gx.toFixed(1));
    shadowRef.current?.setAttribute("cy", gy.toFixed(1));
    shadowRef.current?.setAttribute("rx", ((s / 24) * Math.max(2.4, 5 - z * 0.4)).toFixed(1));
  };
  const placeMe = (x: number, y: number) => {
    const [px, py, s] = FIELD.project(x, y);
    meRef.current?.setAttribute("transform", `translate(${px.toFixed(1)} ${py.toFixed(1)}) scale(${(s / 24).toFixed(3)})`);
  };
  const reset = () => {
    cancelAnimationFrame(frame.current);
    placeBall(ball[0], ball[1], 0.9);
    placeMe(me[0], me[1]);
    trailRef.current?.setAttribute("d", "");
    ringRef.current?.setAttribute("opacity", "0");
  };

  useImperativeHandle(ref, () => ({
    reset,
    play: (shot, tone) =>
      new Promise<void>((resolve) => {
        reset();
        const trail = trailRef.current;
        const ring = ringRef.current;
        if (!trail || !ring) return resolve();
        trail.setAttribute("stroke", TONES[tone]);
        ring.setAttribute("stroke", TONES[tone]);
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        const points = shot.move
          ? Array.from({ length: 21 }, (_, i) => [me[0] + ((shot.move![0] - me[0]) * i) / 20, me[1] + ((shot.move![1] - me[1]) * i) / 20, 0] as [number, number, number])
          : flight(ball, shot);
        const path = points.map(([x, y, z]) => FIELD.project(x, y, z));
        const duration = shot.move ? 620 : shot.high ? 1250 : 780;
        const started = performance.now();

        const draw = (now: number) => {
          // L'horloge de la première image peut être légèrement en avance sur `started`
          const t = still ? 1 : Math.min(1, Math.max(0, now - started) / duration);
          const eased = shot.move ? 1 - (1 - t) ** 2 : t;
          const at = eased * (points.length - 1);
          const i = Math.min(points.length - 2, Math.floor(at));
          const k = at - i;
          const [x, y, z] = [0, 1, 2].map((d) => points[i][d] + (points[i + 1][d] - points[i][d]) * k);
          trail.setAttribute("d", "M" + path.slice(0, i + 1).map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`).join("L"));
          if (shot.move) placeMe(x, y);
          else placeBall(x, y, z);
          if (t < 1) {
            frame.current = requestAnimationFrame(draw);
            return;
          }
          const [ex, ey, es] = path[path.length - 1];
          ring.setAttribute("cx", ex.toFixed(1));
          ring.setAttribute("cy", ey.toFixed(1));
          ring.setAttribute("rx", (es * 0.62).toFixed(1));
          ring.setAttribute("ry", (es * 0.26).toFixed(1));
          ring.setAttribute("opacity", "1");
          resolve();
        };
        frame.current = requestAnimationFrame(draw);
      }),
  }));

  useEffect(() => {
    reset();
    return () => cancelAnimationFrame(frame.current);
    // La scène est recréée (key) à chaque nouvelle situation
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const far = [...opponents].sort((a, b) => b[1] - a[1]);
  const [bx, by, bs] = FIELD.project(ball[0], ball[1], 0.9);
  return (
    <CourtScene cam={FIELD} label={label} behindNet={far.map((o, i) => <Pawn key={i} at={o} color={COLORS.them} />)}>
      <ellipse ref={ringRef} fill="none" strokeWidth="2.4" opacity="0" />
      <path ref={trailRef} fill="none" strokeWidth="2.6" strokeDasharray="1 6" strokeLinecap="round" />
      <ellipse ref={shadowRef} ry="1.8" fill="#04183c" fillOpacity="0.4" />
      <Pawn at={mate} color={COLORS.mate} />
      <Pawn ref={meRef} at={me} color={COLORS.me} label="Toi" />
      <g ref={ballRef} transform={`translate(${bx} ${by}) scale(${bs / 24})`}>
        <circle r="5.2" fill="var(--ball)" stroke="#0b1b33" strokeWidth="1.4" />
        <path d="M-4 -2.4Q0 0.4 4 -2.4" fill="none" stroke="#fff" strokeWidth="1.1" />
      </g>
    </CourtScene>
  );
}

// ------------------------------------------------------------
// Partie à remplir : quatre places sur le terrain
// ------------------------------------------------------------
const SEATS = makeCamera(8.6, 21, 6);
const SPOTS: Point[] = [[2.6, 4.6], [7.4, 4.6], [2.6, 15.4], [7.4, 15.4]];

export type Seat = { name: string; avatar?: string | null; me?: boolean } | null;

export function SeatsCourt({ seats, onEmpty, label }: { seats: Seat[]; onEmpty?: () => void; label: string }) {
  const clip = useId();
  const draw = (i: number) => {
    const seat = seats[i] ?? null;
    const [x, y, s] = SEATS.project(SPOTS[i][0], SPOTS[i][1], 1);
    const [gx, gy] = SEATS.project(SPOTS[i][0], SPOTS[i][1]);
    const r = 11 + s * 0.3;
    // De l'autre côté du filet, le prénom passe au-dessus : le filet le cacherait en dessous
    const far = i > 1;
    return (
      <g key={i} onClick={seat ? undefined : onEmpty} style={seat || !onEmpty ? undefined : { cursor: "pointer" }}>
        <ellipse cx={gx} cy={gy + 3} rx={r * 0.8} ry={r * 0.22} fill="#04183c" fillOpacity="0.3" />
        {seat ? (
          <>
            <circle cx={x} cy={y} r={r + 2} fill={seat.me ? "var(--ball)" : "#fff"} />
            {seat.avatar ? (
              <>
                <clipPath id={`${clip}${i}`}><circle cx={x} cy={y} r={r} /></clipPath>
                <image href={seat.avatar} x={x - r} y={y - r} width={2 * r} height={2 * r} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clip}${i})`} />
              </>
            ) : (
              <text x={x} y={y + r * 0.36} textAnchor="middle" fontSize={r} fontWeight="700" fill="#0b1b33" style={{ fontFamily: "var(--pj-title)" }}>{seat.name[0]?.toUpperCase()}</text>
            )}
            <text x={x} y={far ? y - r - 8 : y + r + 15} textAnchor="middle" fontSize="13" fontWeight="600" fill="#fff" style={{ fontFamily: "var(--pj-body)" }}>{seat.me ? "Toi" : seat.name.length > 13 ? `${seat.name.slice(0, 12)}…` : seat.name}</text>
          </>
        ) : (
          <>
            <circle cx={x} cy={y} r={r + 1} fill="#04183c" fillOpacity="0.28" stroke="#fff" strokeWidth="1.8" strokeDasharray="4 4" />
            <path d={`M${x - 6} ${y}H${x + 6}M${x} ${y - 6}V${y + 6}`} stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
          </>
        )}
      </g>
    );
  };
  return (
    <CourtScene cam={SEATS} label={label} behindNet={<>{draw(2)}{draw(3)}</>}>
      {draw(0)}
      {draw(1)}
    </CourtScene>
  );
}
