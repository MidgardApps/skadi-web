import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { toBase64 } from "../../crypto/bytes.ts";
import { formatDay } from "../../format.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Check, Form, Input, value } from "../parts/Form.tsx";
import { Section } from "../parts/Page.tsx";
import { Failure, Loaded } from "../parts/States.tsx";
import { useMe, useTeam } from "../session.tsx";
import { Face } from "./Face.tsx";
import { squarePhoto } from "./photo.ts";

type Profile = Schemas["ProfileView"];
type Body = Schemas["ProfileBody"];

/** Where a member decides whether the team sees their name and photo. */
export function OwnProfile() {
  const { read } = useServices();
  const { id, name } = useTeam();
  const me = useMe();
  const consent = useQuery(read.consent(id));
  const profiles = useQuery(read.profiles(id));
  return (
    <Section
      title="O meu nome e fotografia"
      intro={`Só se quiseres. Sem isto, a equipa ${name} vê-te como ${me.alias}.`}
    >
      <Loaded query={consent}>
        {(text) => (
          <Loaded query={profiles}>
            {(rows) => {
              const own = rows.find((row) => row.user_id === me.id);
              return <ProfileForm key={own?.consented_at ?? "none"} consent={text} own={own} />;
            }}
          </Loaded>
        )}
      </Loaded>
    </Section>
  );
}

/** Build the photo to send. Without a choice the server keeps the one it has. */
async function photoOf(file: File | undefined, remove: boolean): Promise<Pick<Body, "photo">> {
  if (remove) {
    return { photo: null };
  }
  return file ? { photo: toBase64(await squarePhoto(file)) } : {};
}

function ProfileForm({ consent, own }: { consent: Schemas["Consent"]; own?: Profile }) {
  const { api } = useServices();
  const { alias } = useMe();
  const params = { path: { team_id: useTeam().id } };
  const [file, setFile] = useState<File>();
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
      {own ? (
        <div className="flex items-center gap-3 text-sm">
          <Face alias={alias} profile={own} />
          <p className="min-w-0 break-words text-ink">
            {own.name}
            <span className="block text-xs text-soft">
              À vista da equipa desde {formatDay(own.consented_at)}
            </span>
          </p>
        </div>
      ) : null}
      <Form
        onSubmit={show.act}
        submit={own ? "Guardar" : "Mostrar à equipa"}
        busy={show.busy}
        error={show.error}
        look={own ? "quiet" : "main"}
        extra={
          own ? (
            <Action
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
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Nome" name="name" defaultValue={own?.name} required maxLength={80} />
          <Input
            label="Fotografia (opcional)"
            onChange={(event) => setFile(event.target.files?.[0])}
            type="file"
            accept="image/*"
            help="Fica quadrada e pequena, e sem o local nem a data em que foi tirada."
          />
        </div>
        {own?.has_photo ? <Check label="Retirar a fotografia" name="no_photo" value="1" /> : null}
        <p className="max-w-prose text-sm text-ink">{consent.text}</p>
        <Check label="Li e aceito" name="accept" required />
      </Form>
      <Failure text={hide.error} />
    </>
  );
}
