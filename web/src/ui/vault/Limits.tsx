import { ICONS } from "../parts/icons.ts";
import { Section } from "../parts/Page.tsx";

const LIMITS = [
  "Quem abre os teus dados pode copiá-los. Partilha só o que a prova pede.",
  "Se esqueceres a palavra-passe do cofre, ninguém o abre, nem quem gere o serviço.",
  "O servidor sabe com que equipa partilhaste, para que prova e quando. Não sabe o que partilhaste.",
  "Quem controla o servidor pode mudar o código deste site e ler o que escreveres depois disso.",
  "Um dispositivo perdido com o cofre aberto mostra os teus dados. Fecha o cofre quando acabares. Quem administra uma equipa troca também a chave da equipa.",
];

/** What the vault does not prevent, so that nobody reads more protection into it than there is. */
export function Limits() {
  return (
    <Section title="O que o cofre não resolve" icon={ICONS.warning}>
      <ul className="list-disc space-y-1.5 pl-5 text-sm text-soft">
        {LIMITS.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
    </Section>
  );
}
