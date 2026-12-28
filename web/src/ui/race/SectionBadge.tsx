import { useQuery } from "@tanstack/react-query";

import { useServices } from "../context.tsx";
import { Badge } from "../parts/Page.tsx";
import { useTeam } from "../session.tsx";

/** Name the section that a race belongs to. A race of the whole team has no badge. */
export function SectionBadge({ id }: { id: string | null }) {
  const { read } = useServices();
  const query = useQuery({ ...read.sections(useTeam().id), enabled: id !== null });
  const name = query.data?.find((row) => row.id === id)?.name;
  return name ? <Badge tone="info">{name}</Badge> : null;
}
