/** What pages read. One place keeps the keys of the cache and the addresses together. */

import { queryOptions } from "@tanstack/react-query";

import { allPages } from "./paging.ts";
import type { KeyOwner } from "../crypto/envelope.ts";
import { readView } from "../vault/teamKey.ts";
import { ask, askPage, Problem, type Api, type Schemas } from "./client.ts";

type Window = { first?: string; last?: string };
/** Which boards of the league to read. */
export interface BoardQuery {
  kind: "training" | "race";
  year?: number;
  month?: number;
  section_id?: string;
}

function team(teamId: string) {
  return { params: { path: { team_id: teamId } } };
}

function race(teamId: string, raceId: string) {
  return { params: { path: { team_id: teamId, race_id: raceId } } };
}

/** One place of a race in the season. Without `entryId` the server picks one. */
function entry(teamId: string, raceId: string, entryId: string | undefined) {
  const { path } = race(teamId, raceId).params;
  return { params: { path, query: { entry_id: entryId } } };
}

async function readMe(api: Api): Promise<Schemas["Me"] | null> {
  try {
    const me = await ask(api.GET("/api/v1/auth/me"));
    api.trust(me.csrf_token);
    return me;
  } catch (error) {
    if (error instanceof Problem && error.status === 401) {
      return null;
    }
    throw error;
  }
}

/** Tell the server to send no more push to an address. */
export function forgetBrowser(api: Api, address: string): Promise<unknown> {
  return ask(api.POST("/api/v1/me/notices/browsers/forget", { body: { address } }));
}

/** Build the reads for one client. */
export function reads(api: Api) {
  return {
    me: () =>
      queryOptions({
        queryKey: ["me"],
        queryFn: async ({ client }) => {
          const before = client.getQueryData<Schemas["Me"] | null>(["me"]);
          const now = await readMe(api);
          if (before && before.id !== now?.id) {
            // Another tab changed the account. What was read for the one before is not for this one.
            client.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
          }
          return now;
        },
      }),
    sessions: () =>
      queryOptions({
        queryKey: ["sessions"],
        queryFn: () => ask(api.GET("/api/v1/auth/sessions")),
      }),
    factor: () =>
      queryOptions({
        queryKey: ["factor"],
        queryFn: () => ask(api.GET("/api/v1/auth/factor")),
      }),
    accounts: (q: string) =>
      queryOptions({
        queryKey: ["admin", "accounts", q],
        queryFn: () => ask(api.GET("/api/v1/admin/accounts", { params: { query: { q } } })),
      }),
    allInvitations: () =>
      queryOptions({
        queryKey: ["admin", "invitations"],
        queryFn: () => ask(api.GET("/api/v1/admin/invitations")),
      }),
    model: () =>
      queryOptions({
        queryKey: ["admin", "model"],
        queryFn: () => ask(api.GET("/api/v1/admin/model")),
        // The worker runs the test, so its end shows by itself.
        refetchInterval: (query) => (query.state.data?.test_state === "waiting" ? 3_000 : false),
      }),
    service: () =>
      queryOptions({
        queryKey: ["admin", "state"],
        queryFn: () => ask(api.GET("/api/v1/admin/state")),
      }),
    actions: () =>
      queryOptions({
        queryKey: ["admin", "actions"],
        queryFn: () => ask(api.GET("/api/v1/admin/actions")),
      }),
    resultPage: (id: string, raceId: string) =>
      queryOptions({
        queryKey: ["result-page", id, raceId],
        queryFn: () =>
          ask(api.GET("/api/v1/teams/{team_id}/races/{race_id}/results/me/page", race(id, raceId))),
        refetchInterval: (query) => (query.state.data?.state === "waiting" ? 4_000 : false),
      }),
    team: (id: string) =>
      queryOptions({
        queryKey: ["team", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}", team(id))),
      }),
    members: (id: string) =>
      queryOptions({
        queryKey: ["members", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/members", team(id))),
      }),
    sections: (id: string) =>
      queryOptions({
        queryKey: ["sections", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/sections", team(id))),
      }),
    sectionMembers: (id: string, sectionId: string) =>
      queryOptions({
        queryKey: ["section-members", id, sectionId],
        queryFn: () =>
          ask(
            api.GET("/api/v1/teams/{team_id}/sections/{section_id}/members", {
              params: { path: { team_id: id, section_id: sectionId } },
            }),
          ),
      }),
    profiles: (id: string) =>
      queryOptions({
        queryKey: ["profiles", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/profiles", team(id))),
      }),
    consent: (id: string) =>
      queryOptions({
        queryKey: ["consent", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/profiles/consent", team(id))),
      }),
    address: (id: string) =>
      queryOptions({
        queryKey: ["address", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/profiles/me/address", team(id))),
      }),
    invitations: (id: string) =>
      queryOptions({
        queryKey: ["invitations", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/invitations", team(id))),
        // The mail leaves some seconds after the invitation, so its state changes by itself.
        refetchInterval: (query) =>
          query.state.data?.some((row) => row.state === "sending") ? 5_000 : false,
      }),
    /** The key of a team, or of a section of it. */
    key: (owner: KeyOwner) =>
      queryOptions({
        queryKey: ["key", owner.teamId, owner.sectionId],
        queryFn: () => readView(api, owner),
      }),
    races: (id: string, query: Window = {}) =>
      queryOptions({
        queryKey: ["races", id, query],
        queryFn: async () => {
          const { items } = await allPages(async (cursor) => {
            const { data, response } = await askPage(
              api.GET("/api/v1/teams/{team_id}/races", {
                params: { path: { team_id: id }, query: { ...query, cursor } },
              }),
            );
            return { items: data, next: response.headers.get("X-Next-Cursor"), whole: data };
          });
          return items;
        },
      }),
    race: (id: string, raceId: string) =>
      queryOptions({
        queryKey: ["race", id, raceId],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/races/{race_id}", race(id, raceId))),
      }),
    changes: (id: string, raceId: string) =>
      queryOptions({
        queryKey: ["changes", id, raceId],
        queryFn: () =>
          ask(api.GET("/api/v1/teams/{team_id}/races/{race_id}/changes", race(id, raceId))),
      }),
    elevation: (id: string, raceId: string, distanceId: string) =>
      queryOptions({
        queryKey: ["elevation", raceId, distanceId],
        staleTime: Number.POSITIVE_INFINITY,
        queryFn: () =>
          ask(
            api.GET("/api/v1/teams/{team_id}/races/{race_id}/distances/{distance_id}/elevation", {
              params: { path: { team_id: id, race_id: raceId, distance_id: distanceId } },
            }),
          ),
      }),
    season: (id: string, year: number) =>
      queryOptions({
        queryKey: ["season", id, year],
        queryFn: () =>
          ask(
            api.GET("/api/v1/teams/{team_id}/season", {
              params: { path: { team_id: id }, query: { year } },
            }),
          ),
      }),
    seasonRace: (id: string, raceId: string, entryId?: string) =>
      queryOptions({
        queryKey: ["season-race", id, raceId, entryId],
        queryFn: () => readSeasonRace(api, id, raceId, entryId),
      }),
    enrollments: (id: string, raceId: string, entryId: string) =>
      queryOptions({
        queryKey: ["enrollments", id, raceId, entryId],
        queryFn: () =>
          ask(
            api.GET(
              "/api/v1/teams/{team_id}/season/{race_id}/enrollments",
              entry(id, raceId, entryId),
            ),
          ),
      }),
    budget: (id: string, year: number, sectionId?: string) =>
      queryOptions({
        queryKey: ["budget", id, year, sectionId],
        queryFn: () =>
          ask(
            api.GET("/api/v1/teams/{team_id}/budget", {
              params: { path: { team_id: id }, query: { year, section_id: sectionId } },
            }),
          ),
      }),
    votes: (id: string) =>
      queryOptions({
        queryKey: ["votes", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/votes", team(id))),
      }),
    ratings: (id: string, raceId: string) =>
      queryOptions({
        queryKey: ["ratings", id, raceId],
        queryFn: () =>
          ask(api.GET("/api/v1/teams/{team_id}/races/{race_id}/ratings", race(id, raceId))),
      }),
    trips: (id: string, raceId: string, entryId: string) =>
      queryOptions({
        queryKey: ["trips", id, raceId, entryId],
        queryFn: () =>
          ask(
            api.GET("/api/v1/teams/{team_id}/season/{race_id}/trips", entry(id, raceId, entryId)),
          ),
      }),
    history: (id: string) =>
      queryOptions({
        queryKey: ["history", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/history", team(id))),
      }),
    presets: () =>
      queryOptions({
        queryKey: ["presets"],
        queryFn: () => ask(api.GET("/api/v1/scoring/presets")),
      }),
    reviews: (id: string, year: number) =>
      queryOptions({
        queryKey: ["reviews", id, year],
        queryFn: () =>
          ask(
            api.GET("/api/v1/teams/{team_id}/reviews", {
              params: { path: { team_id: id }, query: { year } },
            }),
          ),
      }),
    ranking: (id: string, sectionId?: string) =>
      queryOptions({
        queryKey: ["ranking", id, sectionId],
        queryFn: async (): Promise<Schemas["Ranking"]> => {
          const { items, first } = await allPages(async (cursor) => {
            const query = { cursor };
            const data = await ask(
              sectionId
                ? api.GET("/api/v1/teams/{team_id}/sections/{section_id}/ranking", {
                    params: { path: { team_id: id, section_id: sectionId }, query },
                  })
                : api.GET("/api/v1/teams/{team_id}/ranking", {
                    params: { path: { team_id: id }, query },
                  }),
            );
            return { items: data.items, next: data.next_cursor, whole: data };
          });
          return { ...first, items, next_cursor: null };
        },
      }),
    results: (id: string, raceId: string) =>
      queryOptions({
        queryKey: ["results", id, raceId],
        queryFn: () =>
          ask(api.GET("/api/v1/teams/{team_id}/races/{race_id}/results", race(id, raceId))),
      }),
    wanted: (id: string, raceId: string) =>
      queryOptions({
        queryKey: ["wanted", id, raceId],
        queryFn: () =>
          ask(api.GET("/api/v1/teams/{team_id}/season/{race_id}/wanted", race(id, raceId))),
      }),
    statistics: (id: string, year?: number, section?: string) =>
      queryOptions({
        queryKey: ["statistics", id, year, section],
        queryFn: () =>
          ask(
            api.GET("/api/v1/teams/{team_id}/statistics", {
              params: {
                path: { team_id: id },
                query: { ...(year ? { year } : {}), ...(section ? { section_id: section } : {}) },
              },
            }),
          ),
      }),
    league: (id: string) =>
      queryOptions({
        queryKey: ["league", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/league", team(id))),
      }),
    boards: (id: string, query: BoardQuery) =>
      queryOptions({
        queryKey: ["boards", id, query],
        queryFn: () =>
          ask(
            api.GET("/api/v1/teams/{team_id}/league/boards", {
              params: { path: { team_id: id }, query },
            }),
          ),
      }),
    runs: (id: string, year: number, userId: string) =>
      queryOptions({
        queryKey: ["runs", id, year, userId],
        queryFn: () =>
          ask(
            api.GET("/api/v1/teams/{team_id}/league/runs", {
              params: { path: { team_id: id }, query: { year, user_id: userId } },
            }),
          ),
      }),
    raceRuns: (id: string, raceId: string) =>
      queryOptions({
        queryKey: ["race-runs", id, raceId],
        queryFn: () =>
          ask(api.GET("/api/v1/teams/{team_id}/league/races/{race_id}/runs", race(id, raceId))),
      }),
    ownRefunds: () =>
      queryOptions({
        queryKey: ["own-refunds"],
        queryFn: () => ask(api.GET("/api/v1/me/refunds")),
      }),
    refunds: (id: string, year: number) =>
      queryOptions({
        queryKey: ["refunds", id, year],
        queryFn: () =>
          ask(
            api.GET("/api/v1/teams/{team_id}/refunds", {
              params: { path: { team_id: id }, query: { year } },
            }),
          ),
      }),
    circuits: (id: string) =>
      queryOptions({
        queryKey: ["circuits", id],
        queryFn: () => ask(api.GET("/api/v1/teams/{team_id}/circuits", team(id))),
      }),
    circuit: (id: string, name: string, year: number) =>
      queryOptions({
        queryKey: ["circuit", id, name, year],
        queryFn: () =>
          ask(
            api.GET("/api/v1/teams/{team_id}/circuits/results", {
              params: { path: { team_id: id }, query: { name, year } },
            }),
          ),
      }),
    raceCircuits: (id: string, raceId: string) =>
      queryOptions({
        queryKey: ["race-circuits", id, raceId],
        queryFn: () =>
          ask(api.GET("/api/v1/teams/{team_id}/races/{race_id}/circuits", race(id, raceId))),
      }),
    notices: () =>
      queryOptions({
        queryKey: ["notices"],
        queryFn: () => ask(api.GET("/api/v1/me/notices")),
        refetchInterval: 120_000,
      }),
    channels: () =>
      queryOptions({
        queryKey: ["channels"],
        queryFn: () => ask(api.GET("/api/v1/me/notices/settings")),
      }),
    envelopes: () =>
      queryOptions({
        queryKey: ["envelopes"],
        queryFn: () => ask(api.GET("/api/v1/me/envelopes")),
      }),
    questions: () =>
      queryOptions({
        queryKey: ["questions"],
        queryFn: () => ask(api.GET("/api/v1/me/questions")),
      }),
    resultNames: () =>
      queryOptions({
        queryKey: ["result-names"],
        queryFn: () => ask(api.GET("/api/v1/me/result-names")),
      }),
  };
}

/** Read the place of a race in the season, or nothing when the team has not chosen it. */
async function readSeasonRace(
  api: Api,
  id: string,
  raceId: string,
  entryId?: string,
): Promise<Schemas["SeasonRace"] | null> {
  try {
    return await ask(
      api.GET("/api/v1/teams/{team_id}/season/{race_id}", entry(id, raceId, entryId)),
    );
  } catch (error) {
    if (error instanceof Problem && error.status === 404) {
      return null;
    }
    throw error;
  }
}
