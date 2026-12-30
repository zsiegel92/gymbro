"use client";

import { ArrowRight, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { authPost, EmailSignIn } from "./email-sign-in";
import { Button } from "./ui/button";

const trainingLinks = [
  ["/workout", "Workout"],
  ["/gyms", "Gyms"],
  ["/equipment", "Machine types"],
  ["/exercises", "Exercises"],
  ["/muscle-groups", "Muscles"],
  ["/settings", "Settings"],
];

function TrainingMenuIcon() {
  return (
    <svg className="size-5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M5 6h14M6 12h12M5 18h14"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.75"
      />
      <path
        d="M5.5 14.5 3 12a1.6 1.6 0 0 1 2.5-2 1.6 1.6 0 0 1 2.5 2Zm13 0L16 12a1.6 1.6 0 0 1 2.5-2 1.6 1.6 0 0 1 2.5 2Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function Navbar({
  email,
  training = false,
}: {
  email: string | null;
  training?: boolean;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const links = [...(training ? trainingLinks : []), ["/api/docs", "API docs"]];
  function navigationLinks() {
    return links.map(([href, label]) => {
      if (!href) return null;
      const active =
        pathname === href ||
        pathname.startsWith(`${href}/`) ||
        (href === "/gyms" && pathname.startsWith("/machines/")) ||
        (href === "/workout" &&
          (pathname.startsWith("/workout/") || pathname === "/workouts")) ||
        (href === "/gyms" &&
          (pathname.startsWith("/gyms/") || pathname.startsWith("/gym/")));
      return (
        <Link
          key={href}
          className="nav-link aria-[current=page]:font-semibold aria-[current=page]:underline"
          href={href}
          aria-current={active ? "page" : undefined}
          onClick={() => setMenuOpen(false)}
        >
          {label}
        </Link>
      );
    });
  }

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!menuOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuButton.current?.focus();
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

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
        <nav
          aria-label="Main navigation"
          className={training ? "hidden! lg:flex!" : undefined}
        >
          {navigationLinks()}
        </nav>
        <div className="flex min-w-0 items-center gap-2">
          {training && (
            <Button
              ref={menuButton}
              className="nav-button w-11 lg:hidden"
              size="icon"
              variant="outline"
              aria-label={menuOpen ? "Close navigation" : "Open navigation"}
              aria-controls="compact-navigation"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <X className="size-5" /> : <TrainingMenuIcon />}
            </Button>
          )}
          <Button
            className="nav-button min-w-0 shrink"
            variant={email ? "outline" : "default"}
            onClick={() => {
              if (email) void signOut();
              else setOpen(!open);
            }}
            disabled={busy}
            aria-expanded={email ? undefined : open}
          >
            {email && (
              <span className="nav-email max-[400px]:max-w-12!" title={email}>
                {email}
              </span>
            )}
            {email ? "Log out" : "Sign in"} {!email && <ArrowRight size={15} />}
          </Button>
        </div>
      </div>
      {training && (
        <nav
          id="compact-navigation"
          aria-label="Main navigation"
          className={
            menuOpen ? "auth-panel panel lg:hidden! [&_a]:py-2" : "hidden!"
          }
        >
          {navigationLinks()}
        </nav>
      )}
      {open && !email && <EmailSignIn className="auth-panel panel" />}
      {email && error && (
        <p className="auth-panel panel error" role="alert">
          {error}
        </p>
      )}
    </header>
  );
}
