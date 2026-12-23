/** @jest-environment node */
import { targetFrom } from "@/lib/player/links";

const id = "7b0c1a52-1f0e-4a53-9c0d-0a1b2c3d4e5f";
const from = (q: string) => targetFrom(new URLSearchParams(q));

describe("liens vers un écran de l'app", () => {
  test("onglets", () => {
    expect(from("")).toEqual({ tab: "matchs", sheet: null });
    expect(from("onglet=classement").tab).toBe("classement");
    expect(from("onglet=nimporte").tab).toBe("matchs");
  });
  test("écrans et identifiants", () => {
    expect(from(`match=${id}`).sheet).toEqual({ type: "match", id });
    expect(from(`partie=${id}`).sheet).toEqual({ type: "game", id });
    expect(from(`joueur=${id}`).sheet).toMatchObject({ type: "player", playerKey: `u:${id}` });
    expect(from("ecran=premium").sheet).toEqual({ type: "premium" });
    expect(from("premium_success=true").sheet).toEqual({ type: "premium", thanks: true });
  });
  test("une valeur inattendue n'ouvre rien", () => {
    for (const q of ["match=1;drop", "partie=../x", "ecran=toString", "ecran=__proto__", "joueur="]) expect(from(q).sheet ?? null).toBeNull();
  });
});
