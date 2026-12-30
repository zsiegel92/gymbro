"use client";

import { type LucideIcon, Trash2 } from "lucide-react";
import { type ReactNode, useId, useRef, useState } from "react";
import { Button } from "./button";

export function ConfirmAction({
  label,
  title,
  children,
  action,
  disabled,
  icon: Icon = Trash2,
}: {
  label: string;
  title: string;
  children: ReactNode;
  action: () => Promise<unknown>;
  disabled?: boolean;
  icon?: LucideIcon;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const lock = useRef(false);
  const heading = useId();
  const description = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirmDelete() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
      dialog.current?.close();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not complete the action.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="destructive"
        size="touch"
        disabled={disabled}
        onClick={() => {
          setError("");
          dialog.current?.showModal();
          cancel.current?.focus();
        }}
      >
        <Icon aria-hidden="true" /> {label}
      </Button>
      <dialog
        ref={dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={heading}
        aria-describedby={description}
        aria-busy={busy}
        className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[min(28rem,calc(100%-2rem))] overflow-y-auto rounded-2xl border bg-card p-5 text-card-foreground shadow-xl backdrop:bg-black/55 sm:p-6"
        onCancel={(event) => {
          if (lock.current) event.preventDefault();
        }}
      >
        <span className="mb-3 grid size-10 place-items-center rounded-xl bg-destructive/10 text-destructive">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <h2 className="break-words text-lg font-semibold" id={heading}>
          {title}
        </h2>
        <p
          className="mb-5 mt-2 break-words text-sm leading-relaxed text-muted-foreground"
          id={description}
        >
          {children}
        </p>
        {error && (
          <p role="alert" className="my-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            ref={cancel}
            type="button"
            variant="outline"
            size="touch"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="touch"
            disabled={busy}
            onClick={() => void confirmDelete()}
          >
            {busy ? "Working…" : label}
          </Button>
        </div>
      </dialog>
    </>
  );
}
