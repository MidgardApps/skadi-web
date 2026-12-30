import { Choices } from "../parts/Choices.tsx";
import { ICONS } from "../parts/icons.ts";
import { Empty } from "../parts/States.tsx";
import { useParam } from "../parts/useParam.ts";
import { useMe } from "../session.tsx";
import { OwnAddress } from "../team/OwnAddress.tsx";
import { OwnProfile } from "../team/OwnProfile.tsx";

/** What each team sees of this account. Without a choice it sees only the name of the account. */
export function VisibilityPage() {
  const { teams } = useMe();
  const [param, choose] = useParam("equipa");
  const team = teams.find((item) => item.id === param) ?? teams[0];
  if (!team) {
    return (
      <Empty title="Ainda não estás em nenhuma equipa" icon={ICONS.team}>
        Quando entrares numa, escolhes aqui o que ela vê de ti.
      </Empty>
    );
  }
  return (
    <>
      {teams.length > 1 ? (
        <Choices
          label="Equipa a mostrar"
          options={teams.map(({ id, name }) => ({ value: id, label: name, icon: ICONS.team }))}
          value={team.id}
          onChange={choose}
        />
      ) : null}
      <OwnProfile key={`name-${team.id}`} team={team} />
      <OwnAddress key={`address-${team.id}`} team={team} />
    </>
  );
}
