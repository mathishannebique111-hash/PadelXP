"use client";

import { Camera } from "lucide-react";
import { useRef, useState } from "react";
import { api } from "../api";
import { usePlayer } from "../store";
import { Avatar, Button, Segmented, Sheet } from "../ui";

type SideValue = "left" | "right" | "indifferent";

/** Réduit la photo à 512 px avant l'envoi : rapide même en 4G */
async function shrink(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  const size = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(512, size);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.drawImage(image, (image.width - size) / 2, (image.height - size) / 2, size, size, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}

export function ProfileSheet({ onClose, closing, nested }: { onClose: () => void; closing?: boolean; nested?: boolean }) {
  const { snap, patch, toast } = usePlayer();
  const { me } = snap;
  const [firstName, setFirstName] = useState(me.firstName);
  const [lastName, setLastName] = useState(me.lastName);
  const [side, setSide] = useState<SideValue>(me.side ?? "indifferent");
  const [busy, setBusy] = useState<"save" | "photo" | "delete" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const save = async () => {
    setBusy("save");
    const res = await api("PATCH", "/api/app/profile", { firstName, lastName, side });
    setBusy(null);
    if (!res.ok) return toast(res.error);
    patch((s) => ({ ...s, me: { ...s.me, firstName: firstName.trim(), lastName: lastName.trim(), side } }));
    toast("Profil enregistré");
    onClose();
  };

  const upload = async (picked: File | undefined) => {
    if (!picked) return;
    setBusy("photo");
    try {
      const data = await shrink(picked);
      const res = await fetch("/api/player/profile-photo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ photo_payload: { data, mime: "image/jpeg", filename: "photo.jpg" } }) });
      const reply = (await res.json()) as { photo_url?: string };
      if (!res.ok || !reply.photo_url) throw new Error("envoi");
      const url = reply.photo_url;
      patch((s) => ({ ...s, me: { ...s.me, avatar: url } }));
    } catch {
      toast("Cette photo n'a pas pu être envoyée. Essaie avec une autre.");
    }
    setBusy(null);
  };

  const remove = async () => {
    setBusy("delete");
    const res = await fetch("/api/rgpd/delete-account", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: "DELETE_MY_ACCOUNT" }) }).catch(() => null);
    if (res?.ok) {
      window.location.href = "/logout";
      return;
    }
    setBusy(null);
    toast("La suppression n'a pas abouti. Écris-nous depuis l'aide, on s'en occupe.");
  };

  return (
    <Sheet title="Mon profil" onClose={onClose} closing={closing} nested={nested} footer={<Button tone="ball" wide busy={busy === "save"} disabled={!!busy || firstName.trim().length < 2} onClick={save}>Enregistrer</Button>}>
      <div className="pj-photo">
        <button type="button" onClick={() => file.current?.click()} disabled={busy === "photo"} aria-label="Changer ma photo">
          <Avatar name={firstName || me.firstName} src={me.avatar} size={104} tone="me" />
          <i>{busy === "photo" ? <span className="pj-spin" /> : <Camera size={18} />}</i>
        </button>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      <label className="pj-field"><span>Prénom</span><input className="pj-input" value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" maxLength={30} /></label>
      <label className="pj-field"><span>Nom</span><input className="pj-input" value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" maxLength={30} /></label>
      <div className="pj-field"><span>Ton côté</span><Segmented value={side} onChange={setSide} label="Côté de jeu" options={[{ value: "left", label: "Gauche" }, { value: "right", label: "Droite" }, { value: "indifferent", label: "Les deux" }]} /></div>

      <div className="pj-quiet">
        <a className="pj-link" href="/player/terms" target="_blank">Conditions d&apos;utilisation</a>
        <a className="pj-link" href="/player/privacy" target="_blank">Confidentialité</a>
        {deleting ? (
          <>
            <p>Tes matchs, ton niveau et ton historique seront effacés définitivement.</p>
            <div className="pj-actions"><Button tone="danger" busy={busy === "delete"} onClick={remove}>Supprimer mon compte</Button><Button tone="soft" onClick={() => setDeleting(false)}>Garder</Button></div>
          </>
        ) : <button type="button" className="pj-link" onClick={() => setDeleting(true)}>Supprimer mon compte</button>}
      </div>
    </Sheet>
  );
}
