import { EmailSignIn } from "@/components/email-sign-in";
import { oauthQuery } from "@/lib/auth/oauth-query";

export default async function SignIn({
  searchParams,
}: PageProps<"/mcp/sign-in">) {
  return (
    <main className="shell oauth-page">
      <h1>Connect to Gym Bro</h1>
      <EmailSignIn
        className="panel oauth-form"
        oauthQuery={oauthQuery(await searchParams)}
      />
    </main>
  );
}
