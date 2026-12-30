import { EmailSignIn } from "@/components/email-sign-in";
import { validOAuthQuery } from "@/lib/auth/auth";
import { oauthQuery } from "@/lib/auth/oauth-query";

export default async function SignIn({
  searchParams,
}: PageProps<"/mcp/sign-in">) {
  const query = oauthQuery(await searchParams);
  const valid = query && (await validOAuthQuery(query));
  return (
    <main className="shell oauth-page">
      <h1>Connect to Gym Bro</h1>
      {valid ? (
        <EmailSignIn className="panel oauth-form" oauthQuery={query} />
      ) : (
        <p>Start a new connection in your MCP client.</p>
      )}
    </main>
  );
}
