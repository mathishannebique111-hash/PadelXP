"use client";

import { GetApp, PublicShell } from "./PublicShell";

export function MissingPage({ fonts, text }: { fonts: string; text: string }) {
  return (
    <PublicShell fonts={fonts} eyebrow="Lien introuvable" title="On ne trouve pas ce match" note={text}>
      <GetApp from="lien" title="Organise tes matchs" text="Propose un créneau, tes amis prennent leur place depuis WhatsApp, et vos scores font votre classement." />
    </PublicShell>
  );
}
