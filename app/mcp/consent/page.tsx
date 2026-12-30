import { headers } from "next/headers";
import { McpConsent } from "@/components/mcp-consent";
import { browserPerson, isApproved } from "@/lib/auth/access";
import { validOAuthQuery } from "@/lib/auth/auth";
import { oauthQuery } from "@/lib/auth/oauth-query";
import { oauthClientName } from "@/lib/auth/queries";

export default async function Consent({
  searchParams,
}: PageProps<"/mcp/consent">) {
  const person = await browserPerson(await headers());
  const query = oauthQuery(await searchParams);
  const valid = isApproved(person) && query && (await validOAuthQuery(query));
  const params = new URLSearchParams(query);
  const clientId = params.get("client_id");
  const client =
    valid && clientId ? await oauthClientName(clientId) : undefined;
  const callback = params.get("redirect_uri");
  const callbackUrl =
    valid && callback && URL.canParse(callback) ? new URL(callback) : undefined;

  return (
    <main className="shell oauth-page">
      <section className="panel oauth-form">
        <h1>Connect to Gym Bro</h1>
        {!isApproved(person) ? (
          <p>
            An administrator must approve your account before you can connect an
            MCP client.
          </p>
        ) : valid ? (
          <>
            <p>
              Allow <strong>{client || "this MCP client"}</strong> to read and
              update your gym and workouts as {person.email}?
            </p>
            {callbackUrl && (
              <p>
                Return address:{" "}
                <code>{callbackUrl.host || callbackUrl.protocol}</code>
              </p>
            )}
            <McpConsent query={query} />
          </>
        ) : (
          <p>Start a new connection in your MCP client.</p>
        )}
      </section>
    </main>
  );
}
