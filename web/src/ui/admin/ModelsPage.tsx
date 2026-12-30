import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { formatMoment } from "../../format.ts";
import { aiProvider } from "../../labels.ts";
import { useProve } from "../account/Proof.tsx";
import { useAction, useServices } from "../context.tsx";
import { Action, Input, numeric, Select, value } from "../parts/Form.tsx";
import { ICONS } from "../parts/icons.ts";
import { Badge, Facts, Section } from "../parts/Page.tsx";
import { Failure, Loaded, Message } from "../parts/States.tsx";
import { ProofForm } from "./ProofForm.tsx";

type Model = Schemas["ModelView"];

/** Why a test failed. A code of the provider, such as `HTTP 401`, stays as it is. */
const REASONS: Readonly<Record<string, string>> = {
  budget: "O limite de hoje já foi gasto.",
  key: "A chave guardada já não se lê. Escreve-a outra vez.",
  "HTTP 401": "O fornecedor recusou a chave.",
  "HTTP 403": "O fornecedor recusou a chave.",
  "HTTP 404": "O fornecedor não conhece este modelo.",
  "HTTP 429": "O fornecedor diz que são pedidos a mais, ou que falta saldo.",
  unreadable: "O modelo respondeu, mas não no formato pedido.",
  wrong: "O modelo respondeu, mas errou a pergunta de teste.",
};

/** The language model that says which column of a list of results is which. */
export function ModelsPage() {
  const { read } = useServices();
  const query = useQuery(read.model());
  return (
    <Loaded query={query}>
      {(model) => (
        <>
          <Current model={model} />
          <Choice key={`${model.provider} ${model.model} ${model.key_set_at}`} model={model} />
        </>
      )}
    </Loaded>
  );
}

function TestResult({ model }: { model: Model }) {
  const { test_state: state, test_note: note } = model;
  if (state === "waiting") {
    return <Message>O teste está a correr…</Message>;
  }
  if (state === "works") {
    return <Message tone="good">O modelo respondeu bem, em {note}.</Message>;
  }
  return state === "failed" ? (
    <Message tone="bad">O teste falhou. {REASONS[note] ?? `Motivo: ${note}.`}</Message>
  ) : null;
}

function Current({ model }: { model: Model }) {
  return (
    <Section
      title="Modelo dos resultados"
      icon={ICONS.model}
      intro="O Skadi lê as listas de resultados sozinho. Só quando não percebe as colunas é que pergunta a um modelo qual é qual. O modelo vê os títulos e a forma das colunas, e nunca nomes, dorsais nem tempos. A resposta fica guardada."
      actions={
        <Badge tone={model.provider ? "good" : "neutral"}>
          {model.provider ? "Ligado" : "Desligado"}
        </Badge>
      }
    >
      {model.provider ? (
        <Chosen model={model} provider={model.provider} />
      ) : (
        <p className="text-sm text-ink">
          Sem modelo, o Skadi lê só as listas cujas colunas têm títulos conhecidos.
        </p>
      )}
    </Section>
  );
}

function Chosen({ model, provider }: { model: Model; provider: string }) {
  const { api } = useServices();
  const test = useAction(() => ask(api.POST("/api/v1/admin/model/test")));
  const [forgetting, setForgetting] = useState(false);
  return (
    <>
      <Facts
        rows={[
          ["Fornecedor", aiProvider(provider)],
          ["Modelo", model.model],
          ["Perguntas hoje", `${model.calls_today} de ${model.daily_calls}`],
          ["Chave guardada", model.key_set_at ? formatMoment(model.key_set_at) : null],
        ]}
      />
      {model.key_unreadable ? <Message tone="bad">{REASONS.key}</Message> : null}
      <TestResult model={model} />
      <Failure text={test.error} />
      {forgetting ? (
        <Forget onCancel={() => setForgetting(false)} />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Action
            icon={ICONS.check}
            busy={test.busy || model.test_state === "waiting"}
            onClick={() => test.act()}
          >
            Testar o modelo
          </Action>
          <Action look="danger" icon={ICONS.remove} onClick={() => setForgetting(true)}>
            Desligar
          </Action>
        </div>
      )}
    </>
  );
}

function Forget({ onCancel }: { onCancel: () => void }) {
  const { api } = useServices();
  const prove = useProve();
  const forget = useAction(async (form: FormData) =>
    ask(api.POST("/api/v1/admin/model/forget", { body: await prove(form) })),
  );
  return (
    <ProofForm
      action={forget}
      submit="Apagar modelo e chave"
      icon={ICONS.remove}
      look="danger"
      onCancel={onCancel}
    />
  );
}

function Choice({ model }: { model: Model }) {
  const { api } = useServices();
  const [provider, setProvider] = useState(model.provider ?? "gemini");
  const prove = useProve();
  const save = useAction(async (form: FormData) => {
    const key = value(form, "api_key");
    return ask(
      api.PUT("/api/v1/admin/model", {
        body: {
          ...(await prove(form)),
          provider: provider as Schemas["Provider"],
          model: value(form, "model"),
          daily_calls: numeric(form, "daily_calls") ?? 0,
          ...(key ? { api_key: key } : {}),
        },
      }),
    );
  });
  // A key never goes to another provider.
  const kept = provider === model.provider && !model.key_unreadable;
  return (
    <Section title={model.provider ? "Mudar o modelo" : "Escolher um modelo"} icon={ICONS.edit}>
      <ProofForm action={save} submit="Guardar modelo" icon={ICONS.save}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Fornecedor"
            value={provider}
            onChange={(event) => setProvider(event.target.value)}
            options={model.providers.map(({ code }) => [code, aiProvider(code)] as const)}
          />
          <ModelName key={provider} model={model} provider={provider} />
          <Input
            label="Perguntas por dia, no máximo"
            name="daily_calls"
            type="number"
            min="0"
            max="1000"
            required
            defaultValue={model.daily_calls}
          />
          <Input
            label="Chave do fornecedor"
            name="api_key"
            type="password"
            autoComplete="off"
            minLength={8}
            maxLength={400}
            required={!kept}
            help={
              kept
                ? "Deixa vazio para ficar a que está guardada."
                : "Fica cifrada no servidor e não volta a aparecer."
            }
          />
        </div>
      </ProofForm>
    </Section>
  );
}

function ModelName({ model, provider }: { model: Model; provider: string }) {
  const suggestions = useId();
  const names = model.providers.find((item) => item.code === provider)?.models ?? [];
  return (
    <>
      <Input
        label="Modelo"
        name="model"
        list={suggestions}
        maxLength={100}
        pattern="[A-Za-z0-9][A-Za-z0-9._:\/\-]*"
        autoComplete="off"
        spellCheck={false}
        required
        defaultValue={provider === model.provider ? model.model : names[0]}
      />
      <datalist id={suggestions}>
        {names.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </>
  );
}
