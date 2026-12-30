"use client";

import { useState } from "react";
import { authPost } from "./email-sign-in";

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
    <div className="oauth-form">
      <div className="access-actions">
        <button
          className="primary"
          type="button"
          disabled={busy}
          onClick={() => {
            void consent(true);
          }}
        >
          Allow access
        </button>
        <button
          className="secondary"
          type="button"
          disabled={busy}
          onClick={() => {
            void consent(false);
          }}
        >
          Deny
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
