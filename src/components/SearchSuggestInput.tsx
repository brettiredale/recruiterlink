"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { SearchSuggestion } from "@/lib/data";
import { cx } from "./cx";
import { PinIcon, SearchIcon, SparkleIcon } from "./icons";

export type SearchSuggestInputProps = {
  id: string;
  name: string;
  defaultValue?: string;
  placeholder?: string;
  className?: string;
};

const KIND_LABEL: Record<SearchSuggestion["kind"], string> = {
  country: "Country",
  city: "City",
  specialism: "Specialism",
  agency: "Agency",
};

/** Text typed so far, as the suggestion address expects it. */
function normalise(text: string) {
  return text.trim().replace(/\s+/g, " ").slice(0, 80).toLowerCase();
}

function detail(s: SearchSuggestion) {
  if (s.kind === "agency") return s.place;
  const count =
    s.agencyCount != null
      ? `${s.agencyCount.toLocaleString("en-GB")} ${s.agencyCount === 1 ? "agency" : "agencies"}`
      : null;
  return [s.kind === "city" ? s.place : null, count].filter(Boolean).join(" · ") || null;
}

/**
 * The search text box with a list of suggestions under it. Picking a
 * suggestion opens that page; Enter on its own still sends the form, so the
 * box works the same without scripts.
 */
export function SearchSuggestInput({
  id,
  name,
  defaultValue,
  placeholder,
  className,
}: SearchSuggestInputProps) {
  const router = useRouter();
  const listId = `${id}-list`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  // Suggestions by typed text, so going back a letter needs no new fetch.
  const [results, setResults] = useState<Record<string, SearchSuggestion[]>>({});
  // The last text that got an answer: its list stays up while the next loads.
  const [lastKey, setLastKey] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const key = normalise(typed);
  const items = results[key] ?? results[lastKey] ?? [];

  // Fetch suggestions a moment after the visitor stops typing.
  useEffect(() => {
    if (key.length < 2 || results[key]) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/suggest?q=${encodeURIComponent(key)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const body = (await res.json()) as { suggestions?: SearchSuggestion[] };
        const list = Array.isArray(body.suggestions) ? body.suggestions : [];
        setResults((known) => ({ ...known, [key]: list }));
        setLastKey(key);
      } catch {
        // Suggestions are optional; the search itself still works.
      }
    }, 150);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, results]);

  const text = typed.trim();
  const showList = open && text.length >= 2 && items.length > 0;
  // The last row repeats a plain search for the typed text.
  const rowCount = showList ? items.length + 1 : 0;

  function submitSearch() {
    inputRef.current?.form?.requestSubmit();
    setOpen(false);
  }

  function choose(index: number) {
    if (index < items.length) {
      setOpen(false);
      router.push(items[index].href);
    } else {
      submitSearch();
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!showList) {
        if (items.length > 0 && text.length >= 2) setOpen(true);
        return;
      }
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => {
        const next = current + step;
        if (next < -1) return rowCount - 1;
        if (next >= rowCount) return -1;
        return next;
      });
    } else if (event.key === "Enter") {
      if (showList && active >= 0) {
        event.preventDefault();
        choose(active);
      } else {
        setOpen(false);
      }
    } else if (event.key === "Escape") {
      if (showList) {
        event.preventDefault();
        setOpen(false);
        setActive(-1);
      }
    }
  }

  const optionId = (index: number) => `${id}-opt-${index}`;

  return (
    <>
      <input
        ref={inputRef}
        id={id}
        type="search"
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        required
        autoComplete="off"
        enterKeyHint="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined}
        className={className}
        onInput={(event) => {
          setTyped(event.currentTarget.value);
          setActive(-1);
          setOpen(true);
        }}
        onFocus={(event) => {
          if (event.currentTarget.value !== typed) setTyped(event.currentTarget.value);
          setOpen(true);
        }}
        onBlur={() => {
          setOpen(false);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
      />

      <ul
        id={listId}
        role="listbox"
        aria-label="Search suggestions"
        hidden={!showList}
        className="absolute top-[calc(100%+8px)] right-0 left-0 z-40 max-h-[min(70vh,480px)] overflow-y-auto rounded-card border border-line-mid bg-white p-2 text-left shadow-menu"
      >
        {showList
          ? items.map((s, index) => {
              const info = detail(s);
              return (
                <li
                  key={`${s.kind}-${s.href}`}
                  id={optionId(index)}
                  role="option"
                  aria-selected={active === index}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(index)}
                  className={cx(
                    "flex cursor-pointer items-center gap-3 rounded-tile px-3 py-2.5",
                    active === index ? "bg-lavender" : "hover:bg-pale",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cx(
                      "flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                      s.kind === "agency" ? "bg-navy text-white" : "bg-pale text-indigo-deep",
                    )}
                  >
                    {s.kind === "agency" ? (
                      s.name.trim().charAt(0).toUpperCase()
                    ) : s.kind === "specialism" ? (
                      <SparkleIcon size={18} />
                    ) : (
                      <PinIcon size={18} />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-navy">{s.name}</span>
                    {info ? <span className="block truncate text-sm text-muted">{info}</span> : null}
                  </span>
                  <span className="shrink-0 text-xs font-semibold tracking-wide text-muted uppercase">
                    {s.isPremium ? "Featured" : KIND_LABEL[s.kind]}
                  </span>
                </li>
              );
            })
          : null}
        {showList ? (
          <li
            id={optionId(items.length)}
            role="option"
            aria-selected={active === items.length}
            onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => setActive(items.length)}
            onClick={() => choose(items.length)}
            className={cx(
              "mt-1 flex cursor-pointer items-center gap-3 rounded-tile border-t border-line px-3 py-2.5 text-navy",
              active === items.length ? "bg-lavender" : "hover:bg-pale",
            )}
          >
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-pink-tint text-pink-text"
            >
              <SearchIcon size={18} />
            </span>
            <span className="min-w-0 flex-1 truncate">
              Search for <span className="font-semibold">“{text}”</span>
            </span>
          </li>
        ) : null}
      </ul>

      <span className="sr-only" aria-live="polite">
        {showList ? `${items.length} suggestions. Use the arrow keys to choose one.` : ""}
      </span>
    </>
  );
}
