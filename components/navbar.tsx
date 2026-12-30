"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { z } from "zod";
import { read } from "@/lib/api/client";
import { Button } from "./ui/button";

const authReply = z.object({}).passthrough();
function authPost(path: string, json?: object) {
  return read(
    fetch(`/api/auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(json ?? {}),
    }),
    authReply,
  );
}

export function Navbar({
  email,
  approved,
}: {
  email: string | null;
  approved: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
    try {
      if (email) {
        await authPost("sign-out");
        window.location.reload();
      } else if (sent) {
        await authPost("sign-in/email-otp", {
          email: address.trim().toLowerCase(),
          otp: code,
        });
        window.location.reload();
      } else {
        await authPost("email-otp/send-verification-otp", {
          email: address.trim().toLowerCase(),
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
    <header className="site-header">
      <div className="nav-inner">
        <Link href="/" className="brand">
          <Image
            className="brand-mark"
            src="/brand/navbar.svg"
            alt=""
            width={36}
            height={36}
            unoptimized
          />
          <span>
            gym<span className="accent">bro</span>
          </span>
        </Link>
        <nav aria-label="Main navigation">
          {approved && (
            <a className="nav-link" href="#setup">
              Gym setup
            </a>
          )}
          <Link className="nav-link" href="/api/docs">
            API docs
          </Link>
          <Button
            className="nav-button"
            variant={email ? "outline" : "default"}
            onClick={() => {
              if (email) void submit();
              else setOpen(!open);
            }}
            disabled={busy}
            aria-expanded={email ? undefined : open}
          >
            {email && <span className="nav-email">{email}</span>}
            {email ? "Log out" : "Sign in"} {!email && <ArrowRight size={15} />}
          </Button>
        </nav>
      </div>
      {open && !email && (
        <form
          className="auth-panel panel"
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
      )}
      {email && error && (
        <p className="auth-panel panel error" role="alert">
          {error}
        </p>
      )}
    </header>
  );
}
