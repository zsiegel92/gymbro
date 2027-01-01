"use client";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Expand,
  Images,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { type ReactNode, useRef, useState } from "react";
import type { Exercise, MachineType, Setup } from "@/lib/gym/schemas";
import { Button } from "./ui/button";

type Picture = {
  src: string;
  label: string;
  kind?: "exercise" | "machine-type" | "muscle";
};

export function previewSource({ src }: Picture) {
  return src.startsWith("/api/") ? `${src}?preview=1` : src;
}
export type Card = {
  id: string;
  name: string;
  detail: string;
  href?: string;
  status?: string;
  muted?: boolean;
  pictures: Picture[];
};
function photos(
  data: Pick<Setup, "photos">,
  id: string,
  label: string,
  kind: "machine-type" | "exercise",
) {
  return (data.photos ?? [])
    .filter((p) => p.parentId === id && p.kind === kind)
    .map((p) => ({ src: `/api/image/${kind}/${id}/${p.id}`, label, kind }));
}
export function equipmentCard(
  data: Pick<Setup, "photos">,
  item: MachineType,
): Card {
  const config = item.settings;
  return {
    href: `/equipment/${item.id}`,
    id: item.id,
    name: item.name,
    detail:
      config.kind === "linear"
        ? `${config.min}–${config.max} lb · ${config.increment} lb steps`
        : config.kind === "custom"
          ? `${config.weights.join(" · ")} lb`
          : config.kind,
    pictures: photos(data, item.id, item.name, "machine-type"),
  };
}
export function movement(
  data: Pick<Setup, "machineTypes" | "muscles" | "photos">,
  item: Exercise,
): Card {
  const type = data.machineTypes.find((t) => t.id === item.machineTypeId);
  const groups = data.muscles.filter((m) => item.muscleIds.includes(m.id));
  return {
    href: `/exercises/${item.id}`,
    id: item.id,
    name: item.name,
    detail: [type?.name, ...groups.map((m) => m.name)]
      .filter(Boolean)
      .join(" · "),
    pictures: [
      ...photos(data, item.id, `Movement · ${item.name}`, "exercise"),
      ...(type
        ? photos(data, type.id, `Equipment · ${type.name}`, "machine-type")
        : []),
      ...groups.map(
        (m): Picture => ({
          label: `Muscle · ${m.name}`,
          src: m.image,
          kind: "muscle",
        }),
      ),
    ],
  };
}
export function Collection({
  items,
  title,
  action,
  children,
  hero = false,
  record = false,
  catalog = false,
}: {
  items: Card[];
  title: string;
  action?: (card: Card, close: () => void) => ReactNode;
  children?: (card: Card) => ReactNode;
  hero?: boolean;
  record?: boolean | "strip";
  catalog?: boolean;
}) {
  const [layout, setLayout] = useQueryState(
    "view",
    parseAsStringLiteral(["grid", "list"]).withDefault("list"),
  );
  const grid = catalog && layout === "grid";
  const dialog = useRef<HTMLDialogElement>(null);

  const [photo, view] = useState<{ item: Card; index: number } | null>(null);
  const [query, setQuery] = useQueryState("q", {
    defaultValue: "",
    clearOnDefault: true,
  });
  const [localFilter, search] = useState("");
  const filter = catalog ? query : localFilter;
  const browsing = useRef(false);
  const touch = useRef(0);
  const [open, setOpen] = useState(false);
  function show() {
    setOpen(true);
    if (!dialog.current?.open) dialog.current?.showModal();
  }
  function close() {
    browsing.current = false;
    setOpen(false);
    dialog.current?.close();

    view(null);
  }
  function back() {
    if (browsing.current && photo) view(null);
    else close();
  }
  function step(by: number) {
    if (photo)
      view({
        ...photo,
        index:
          (photo.index + by + photo.item.pictures.length) %
          photo.item.pictures.length,
      });
  }
  function card(item: Card, large = false, eager = false) {
    const label = (
      <>
        {" "}
        {item.status && (
          <span
            className={
              item.muted
                ? "text-xs text-muted-foreground"
                : "text-xs font-bold text-primary"
            }
          >
            {item.muted ? "" : "● "}
            {item.status}
          </span>
        )}
        {!record && <strong className="block">{item.name}</strong>}
        <span className="text-sm text-muted-foreground">{item.detail}</span>
      </>
    );
    const pictures = record
      ? item.pictures
      : item.pictures.filter(
          (p, i, a) => a.findIndex((q) => q.label === p.label) === i,
        );
    const strip = (
      <div key={item.id} className="visual-strip">
        {pictures.length ? (
          pictures.map((p, index) => {
            const image = (
              <Image
                src={previewSource(p)}
                width={360}
                height={270}
                alt={p.label}
                loading={eager && index === 0 ? "eager" : "lazy"}
                unoptimized
              />
            );
            if (catalog && item.href && !record)
              return (
                <Link
                  className="visual-thumbnail"
                  href={item.href}
                  key={p.src}
                  aria-label={`Open ${item.name}`}
                >
                  {image}
                </Link>
              );
            return (
              <button
                className="visual-thumbnail"
                type="button"
                key={p.src}
                aria-label={`View ${p.label}`}
                onClick={() => {
                  view({ item, index: item.pictures.indexOf(p) });
                  show();
                }}
              >
                {image}
                {record === true && <small>{p.label}</small>}
              </button>
            );
          })
        ) : (
          <Images className="m-3 text-muted-foreground" />
        )}
      </div>
    );
    if (record === "strip") return strip;
    return (
      <article
        id={large || !children ? undefined : `card-${item.id}`}
        key={item.id}
        className="visual-card"
        data-large={large || hero || record || grid}
      >
        {strip}
        {item.href && !record ? (
          <Link
            href={item.href}
            onClick={close}
            className="min-w-0 flex-1 text-left"
          >
            {label}
          </Link>
        ) : (
          <div className="min-w-0 flex-1">{label}</div>
        )}

        {action?.(item, close)}
        {!large && children?.(item)}
      </article>
    );
  }
  const current = photo?.item.pictures[photo.index];
  const matches = items.filter((i) =>
    `${i.name} ${i.detail}`.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  return (
    <div className="min-w-0">
      {!hero && !record && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <strong>
            {title} · {items.length}
          </strong>
          {catalog ? (
            <Button
              type="button"
              variant="outline"
              size="touch"
              onClick={() => void setLayout(grid ? "list" : "grid")}
            >
              {grid ? "List view" : "Grid view"}
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="touch"
              onClick={() => {
                browsing.current = true;
                show();
              }}
            >
              <Expand />
              Browse
            </Button>
          )}
        </div>
      )}
      {catalog && !record && (
        <input
          className="mb-3"
          type="search"
          aria-label={`Search ${title}`}
          placeholder={`Search ${title.toLowerCase()}`}
          value={filter}
          onChange={(e) => void setQuery(e.target.value)}
        />
      )}
      <div
        className={
          hero || record
            ? ""
            : catalog
              ? grid
                ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                : "grid gap-3"
              : "grid max-h-[56dvh] gap-3 overflow-auto"
        }
      >
        {catalog && !record && items.length > 0 && !matches.length && (
          <p>No matches. Try a different search.</p>
        )}
        {(catalog && !record ? matches : items).map((item, index) =>
          card(item, false, index === 0 && (catalog || !!record || hero)),
        )}
      </div>
      <dialog
        ref={dialog}
        className="gallery"
        aria-label={title}
        onCancel={(e) => {
          e.preventDefault();
          back();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") step(-1);
          if (e.key === "ArrowRight") step(1);
        }}
      >
        <header className="flex items-center justify-between gap-2 pb-3">
          {photo && browsing.current && (
            <Button type="button" variant="ghost" size="touch" onClick={back}>
              <ArrowLeft />
              Back
            </Button>
          )}
          <strong>{current?.label ?? title}</strong>
          <Button type="button" variant="outline" size="touch" onClick={close}>
            <X />
            Close
          </Button>
        </header>
        <div className="gallery-scroll" hidden={!!photo}>
          <input
            type="search"
            aria-label="Search cards"
            placeholder="Search by name or muscle"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {open && browsing.current && matches.map((i) => card(i, true))}
          </div>
        </div>
        {photo && current && (
          <div
            className="grid justify-items-center gap-3"
            onTouchStart={(e) => {
              touch.current = e.touches[0]?.clientX ?? 0;
            }}
            onTouchEnd={(e) => {
              const delta = touch.current - (e.changedTouches[0]?.clientX ?? 0);
              if (Math.abs(delta) > 50) step(Math.sign(delta));
            }}
          >
            <Image
              alt={current.label}
              src={current.src}
              width={900}
              height={800}
              unoptimized
              className="h-[65dvh] w-full object-contain"
            />
            <div className="flex items-center gap-4">
              <Button
                type="button"
                size="touch"
                aria-label="Previous"
                onClick={() => step(-1)}
              >
                <ChevronLeft />
              </Button>
              {photo.index + 1} / {photo.item.pictures.length}
              <Button
                type="button"
                size="touch"
                aria-label="Next"
                onClick={() => step(1)}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
export function TypePicker({
  data,
  types,
  initial,
}: {
  data: Setup;
  types: MachineType[];
  initial?: string;
}) {
  const disclosure = useRef<HTMLDetailsElement>(null);
  const [chosen, choose] = useState(initial);
  const value = types.find((t) => t.id === chosen) ?? types[0];
  const preview = value && equipmentCard(data, value).pictures[0];
  return (
    <div>
      <input type="hidden" name="machineTypeId" value={value?.id ?? ""} />
      <details ref={disclosure}>
        <summary className="text-button">
          {preview && (
            <Image
              className="mr-2 inline size-12 rounded-lg object-cover"
              width={48}
              height={48}
              unoptimized
              alt=""
              loading="eager"
              src={previewSource(preview)}
            />
          )}{" "}
          Equipment · {value?.name ?? "Define a machine type first"}
        </summary>
        <Collection
          title="Equipment type"
          items={types.map((t) => equipmentCard(data, t))}
          action={(item, close) => (
            <Button
              type="button"
              size="touch"
              variant={value?.id === item.id ? "default" : "outline"}
              onClick={() => {
                choose(item.id);
                if (disclosure.current) disclosure.current.open = false;
                close();
              }}
            >
              {value?.id === item.id ? "Selected" : "Choose"}
            </Button>
          )}
        />
      </details>
    </div>
  );
}
