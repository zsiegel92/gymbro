"use client";

import { useState } from "react";
import { authPost } from "./email-sign-in";
import { Button } from "./ui/button";

export function McpConsent({ query }: { query: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function consent(accept: boolean) {
    setBusy(true);
    setError("");
    try {
      const result = await authPost("oauth2/consent", {
        accept,
        oauth_query: query,
      });
      if (!result.url)
        throw new Error("Reconnect from your MCP client to try again.");
      window.location.assign(result.url);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not finish authorization",
      );
      setBusy(false);
    }
  }
  return (
    <div className="mt-3 grid gap-3">
      <div className="access-actions">
        <Button
          size="touch"
          type="button"
          disabled={busy}
          onClick={() => {
            void consent(true);
          }}
        >
          Allow access
        </Button>
        <Button
          size="touch"
          variant="outline"
          type="button"
          disabled={busy}
          onClick={() => {
            void consent(false);
          }}
        >
          Deny
        </Button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
