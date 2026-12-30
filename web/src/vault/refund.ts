/** Send the account of a refund as an athlete, and open it as an admin. */

import { ask, type Api, type Schemas } from "../api/client.ts";
import { ofTeam } from "../crypto/envelope.ts";
import { openAccount, sealAccount, type Account } from "../crypto/refund.ts";
import type { OpenVault } from "./content.ts";
import type { KeyTrust } from "./share.ts";
import { openKnownKey } from "./teamKey.ts";

type Refund = Schemas["RefundView"];

/** Seal the account and ask the team for the money. */
export async function askRefund(
  api: Api,
  open: OpenVault,
  team: KeyTrust,
  wanted: { teamId: string; raceId: string; amountCents: number; account: Account },
): Promise<void> {
  const { teamId, raceId, amountCents, account } = wanted;
  const athleteId = open.document.user_id;
  const id = crypto.randomUUID();
  const address = { teamId, teamKeyVersion: team.version, athleteId, id, amountCents };
  const body = {
    id,
    team_id: teamId,
    race_id: raceId,
    athlete_id: athleteId,
    amount_cents: amountCents,
    document: await sealAccount(team, address, account),
  };
  await ask(api.POST("/api/v1/me/refunds", { body }));
}

function addressOf(refund: Refund, teamKeyVersion: number) {
  return {
    teamId: refund.team_id,
    teamKeyVersion,
    athleteId: refund.user_id,
    id: refund.id,
    amountCents: refund.amount_cents,
  };
}

/** Seal the account again for a request that lost its document. */
export async function sendAgain(
  api: Api,
  team: KeyTrust,
  refund: Refund,
  account: Account,
): Promise<void> {
  const body = await sealAccount(team, addressOf(refund, team.version), account);
  const params = { path: { refund_id: refund.id } };
  await ask(api.PUT("/api/v1/me/refunds/{refund_id}/document", { params, body }));
}

/** Fetch and decrypt the account of a request. It has to be for exactly the request on the screen. */
export async function readAccount(api: Api, open: OpenVault, refund: Refund): Promise<Account> {
  const path = { team_id: refund.team_id };
  const view = await ask(api.GET("/api/v1/teams/{team_id}/key", { params: { path } }));
  const key = await openKnownKey(open, ofTeam(refund.team_id), view);
  const found = await ask(
    api.POST("/api/v1/teams/{team_id}/refunds/{refund_id}/open", {
      params: { path: { ...path, refund_id: refund.id } },
    }),
  );
  const asked: [unknown, unknown][] = [
    [found.id, refund.id],
    [found.team_id, refund.team_id],
    [found.team_key_version, view.version],
    [found.athlete_id, refund.user_id],
    [found.amount_cents, refund.amount_cents],
  ];
  const right = asked.every(([given, wanted]) => given === wanted);
  const account = right
    ? await openAccount(key, addressOf(refund, view.version), found).catch(() => null)
    : null;
  if (!account) {
    throw new Error(
      "Não foi possível abrir estes dados, ou o IBAN não é válido. Não pagues, e pede ao atleta para os enviar outra vez.",
    );
  }
  return account;
}
