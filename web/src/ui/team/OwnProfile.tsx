import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { toBase64 } from "../../crypto/bytes.ts";
import { formatDay } from "../../format.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Check, Form, Input, value } from "../parts/Form.tsx";
import { FilePicker } from "../parts/FilePicker.tsx";
import { ICONS } from "../parts/icons.ts";
import { Section } from "../parts/Page.tsx";
import { Failure, Loaded } from "../parts/States.tsx";
import { useMe } from "../session.tsx";
import { Face } from "./Face.tsx";
import { squarePhoto } from "./photo.ts";

type Profile = Schemas["ProfileView"];
type Body = Schemas["ProfileBody"];

/** A team of the account. */
export interface OwnTeam {
  id: string;
  name: string;
}

/** Where a member decides whether the team sees their name and photo. */
export function OwnProfile({ team: { id, name } }: { team: OwnTeam }) {
  const { read } = useServices();
  const me = useMe();
  const consent = useQuery(read.consent(id));
  const profiles = useQuery(read.profiles(id));
  return (
    <Section
      title="O meu nome e fotografia"
      icon={ICONS.name}
      intro={`Só se quiseres. Sem isto, a equipa ${name} vê-te como ${me.alias}.`}
    >
      <Loaded query={consent}>
        {(text) => (
          <Loaded query={profiles}>
            {(rows) => {
              const own = rows.find((row) => row.user_id === me.id);
              return (
                <ProfileForm key={own?.consented_at ?? "none"} team={id} consent={text} own={own} />
              );
            }}
          </Loaded>
        )}
      </Loaded>
    </Section>
  );
}

const KEEP = { submit: "Guardar", icon: ICONS.save, look: "quiet" } as const;
const SHOW = { submit: "Mostrar à equipa", icon: ICONS.visible, look: "main" } as const;

/** Build the photo to send. Without a choice the server keeps the one it has. */
async function photoOf(file: File | null, remove: boolean): Promise<Pick<Body, "photo">> {
  if (remove) {
    return { photo: null };
  }
  return file ? { photo: toBase64(await squarePhoto(file)) } : {};
}

function ProfileForm({
  team,
  consent,
  own,
}: {
  team: string;
  consent: Schemas["Consent"];
  own?: Profile;
}) {
  const { api } = useServices();
  const { alias } = useMe();
  const params = { path: { team_id: team } };
  const [file, setFile] = useState<File | null>(null);
  const show = useAction(async (form: FormData) =>
    ask(
      api.PUT("/api/v1/teams/{team_id}/profiles/me", {
        params,
        body: {
          name: value(form, "name"),
          consent_version: consent.version,
          ...(await photoOf(file, value(form, "no_photo") !== "")),
        },
      }),
    ),
  );
  const hide = useAction(() => ask(api.DELETE("/api/v1/teams/{team_id}/profiles/me", { params })));
  return (
    <>
      {own ? <Seen team={team} alias={alias} own={own} /> : null}
      <Form
        onSubmit={show.act}
        {...(own ? KEEP : SHOW)}
        busy={show.busy}
        error={show.error}
        extra={
          own ? (
            <Action
              icon={ICONS.hidden}
              look="danger"
              busy={hide.busy}
              confirm="Apagar o teu nome e fotografia desta equipa?"
              onClick={() => hide.act()}
            >
              Deixar de mostrar
            </Action>
          ) : null
        }
      >
        <Input label="Nome" name="name" defaultValue={own?.name} required maxLength={80} />
        <FilePicker
          label="Fotografia (opcional)"
          accept="image/*"
          help="Fica quadrada e pequena, e sem o local nem a data em que foi tirada."
          file={file}
          onFile={setFile}
        />
        {own?.has_photo ? <Check label="Retirar a fotografia" name="no_photo" value="1" /> : null}
        <p className="text-sm text-ink">{consent.text}</p>
        <Check label="Li e aceito" name="accept" required />
      </Form>
      <Failure text={hide.error} />
    </>
  );
}

function Seen({ team, alias, own }: { team: string; alias: string; own: Profile }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <Face team={team} alias={alias} profile={own} />
      <p className="min-w-0 break-words text-ink">
        {own.name}
        <span className="block text-xs text-soft">
          À vista da equipa desde {formatDay(own.consented_at)}
        </span>
      </p>
    </div>
  );
}
