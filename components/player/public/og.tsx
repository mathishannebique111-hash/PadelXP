/** Aperçus affichés par WhatsApp quand on partage un lien : un terrain, une date ou un score, en grand */
import { readFile } from "fs/promises";
import { join } from "path";
import { ImageResponse } from "next/og";
import { makeCamera, poly, type Point } from "@/lib/player/court";

export const ogSize = { width: 1200, height: 630 };
const BLUE = "#0e52c2", DEEP = "#0a3f99", BALL = "#ddf247";

function court({ open = false, players = [], ball }: { open?: boolean; players?: { at: Point; color: string }[]; ball?: Point }): string {
  const cam = makeCamera(open ? 10.5 : 15.5, 22, 4);
  const p = (x: number, y: number, z = 0) => cam.project(x, y, z);
  const line = (a: [number, number, number?], b: [number, number, number?], w: number) => {
    const [x1, y1] = p(...a), [x2, y2] = p(...b);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fff" stroke-width="${w}" stroke-linecap="round"/>`;
  };
  const pawn = ({ at, color }: { at: Point; color: string }) => {
    const [x, y, s] = p(at[0], at[1]);
    return `<g transform="translate(${x} ${y}) scale(${s / 22})"><ellipse rx="12" ry="4.6" fill="#04183c" fill-opacity=".35"/><path d="M-9.5 -4 C-10.5 -20 -8 -27 0 -27 C8 -27 10.5 -20 9.5 -4 C6 -1 -6 -1 -9.5 -4Z" fill="${color}"/><circle cy="-34" r="6.4" fill="${color}"/></g>`;
  };
  const seat = ([x0, y0]: Point, color: string | null) => {
    const [x, y, s] = p(x0, y0, 1);
    const r = 10 + s * 0.3;
    return color
      ? `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`
      : `<circle cx="${x}" cy="${y}" r="${r}" fill="#04183c" fill-opacity=".3" stroke="#fff" stroke-width="2" stroke-dasharray="4 4"/><path d="M${x - 6} ${y}H${x + 6}M${x} ${y - 6}V${y + 6}" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`;
  };
  const far = [...players].filter((x) => x.at[1] > 10).map(pawn).join("");
  const near = [...players].filter((x) => x.at[1] < 10).map(pawn).join("");
  const [bx, by] = ball ? p(ball[0], ball[1], 0.9) : [0, 0];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cam.width} ${cam.height}">
<polygon points="${poly(cam, [[0, 0, 0], [10, 0, 0], [10, 20, 0], [0, 20, 0]])}" fill="#2a70e6"/>
<polygon points="${poly(cam, [[0, 20, 0], [10, 20, 0], [10, 20, 3], [0, 20, 3]])}" fill="#cfe4ff" fill-opacity=".25" stroke="#fff" stroke-opacity=".6"/>
${line([0, 3.05], [10, 3.05], 1.8)}${line([0, 16.95], [10, 16.95], 1.3)}${line([5, 3.05], [5, 16.95], 1.4)}${line([0, 0], [10, 0], 2)}${line([0, 0], [0, 20], 1.4)}${line([10, 0], [10, 20], 1.4)}
${open ? seat([2.6, 15.4], null) + seat([7.4, 15.4], null) : far}
<polygon points="${poly(cam, [[0, 10, 0], [10, 10, 0], [10, 10, 0.92], [0, 10, 0.92]])}" fill="#06204d" fill-opacity=".35"/>${line([0, 10, 0.94], [10, 10, 0.94], 3)}
${open ? seat([2.6, 4.6], BALL) + seat([7.4, 4.6], null) : near}
${ball ? `<circle cx="${bx}" cy="${by}" r="6" fill="${BALL}" stroke="#0b1b33" stroke-width="1.6"/>` : ""}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

export async function preview({ eyebrow, title, text, scene }: { eyebrow: string; title: string; text: string; scene: Parameters<typeof court>[0] }) {
  const font = await readFile(join(process.cwd(), "assets/fonts/BarlowCondensed-Bold.ttf"));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: BLUE, color: "#fff", fontFamily: "Barlow" }}>
        <div style={{ width: 610, display: "flex", flexDirection: "column", padding: "0 0 0 64px" }}>
          <div style={{ fontSize: 40, opacity: 0.9 }}>{eyebrow}</div>
          <div style={{ marginTop: 10, fontSize: title.length > 26 ? 84 : 104, lineHeight: 0.98 }}>{title}</div>
          <div style={{ display: "flex", marginTop: 34 }}>
            <div style={{ padding: "14px 30px 18px", borderRadius: 22, background: BALL, color: "#0b1b33", fontSize: 42 }}>{text}</div>
          </div>
        </div>
        <div style={{ flex: 1, height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: DEEP, borderTopLeftRadius: 60, borderBottomLeftRadius: 60 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={court(scene)} width={490} height={(490 * makeCamera(scene.open ? 10.5 : 15.5, 22, 4).height) / 360} alt="" />
        </div>
      </div>
    ),
    { ...ogSize, fonts: [{ name: "Barlow", data: font, weight: 700, style: "normal" }] },
  );
}
