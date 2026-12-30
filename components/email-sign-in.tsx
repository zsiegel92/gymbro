"use client";

import { useState } from "react";
import { z } from "zod";
import { read } from "@/lib/api/client";
import { Button } from "./ui/button";

const authReply = z.object({ url: z.string().optional() });
export function authPost(path: string, json?: object) {
  return read(
    fetch(`/api/auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(json ?? {}),
    }),
    authReply,
  );
}

export function EmailSignIn({
  className,
  oauthQuery,
}: {
  className: string;
  oauthQuery?: string;
}) {
  const [address, setAddress] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
    const email = address.trim().toLowerCase();
    try {
      if (sent) {
        const result = await authPost("sign-in/email-otp", {
          email,
          otp: code,
          ...(oauthQuery ? { oauth_query: oauthQuery } : {}),
        });
        if (oauthQuery && result.url) window.location.assign(result.url);
        else window.location.reload();
      } else {
        await authPost("email-otp/send-verification-otp", {
          email,
          type: "sign-in",
        });
        setSent(true);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className={className}
      aria-label="Sign in"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <h2>{sent ? "Check your email" : "Sign in by email"}</h2>
      {sent ? (
        <label>
          Eight-digit code
          <input
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{8}"
            maxLength={8}
            required
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
        </label>
      ) : (
        <label>
          Email
          <input
            type="email"
            autoComplete="email"
            required
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
        </label>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <Button className="primary" disabled={busy} type="submit">
        {busy ? "Please wait…" : sent ? "Sign in" : "Send code"}
      </Button>
      {sent && (
        <button
          className="text-button"
          type="button"
          onClick={() => {
            setSent(false);
            setCode("");
            setError("");
          }}
        >
          Use a different email
        </button>
      )}
    </form>
  );
}
