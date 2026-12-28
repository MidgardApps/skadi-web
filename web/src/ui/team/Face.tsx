import type { Schemas } from "../../api/client.ts";
import { useTeam } from "../session.tsx";

/** The photo that a member shows, or the first letter of the alias. The name is always next to it. */
export function Face({ alias, profile }: { alias: string; profile?: Schemas["ProfileView"] }) {
  const { id } = useTeam();
  if (!profile?.has_photo) {
    return (
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-strong font-semibold text-soft uppercase"
      >
        {[...alias][0]}
      </span>
    );
  }
  // The moment of the consent changes with the photo, so a new one replaces the old one on screen.
  const version = encodeURIComponent(profile.consented_at);
  return (
    <img
      src={`/api/v1/teams/${id}/profiles/${profile.user_id}/photo?v=${version}`}
      alt=""
      width={40}
      height={40}
      loading="lazy"
      className="size-10 shrink-0 rounded-full object-cover"
    />
  );
}
