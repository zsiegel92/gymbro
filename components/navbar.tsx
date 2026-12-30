"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { authPost, EmailSignIn } from "./email-sign-in";
import { Button } from "./ui/button";

export function Navbar({
  email,
  approved,
}: {
  email: string | null;
  approved: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setBusy(true);
    setError("");
    try {
      await authPost("sign-out");
      window.location.reload();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Sign-out failed");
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
              if (email) void signOut();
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
      {open && !email && <EmailSignIn className="auth-panel panel" />}
      {email && error && (
        <p className="auth-panel panel error" role="alert">
          {error}
        </p>
      )}
    </header>
  );
}
