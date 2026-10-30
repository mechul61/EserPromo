"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";

type Suggestion = {
  id: number;
  href: string;
  label: string;
  image: string;
};

export function SiteSearchForm({ defaultQuery = "" }: { defaultQuery?: string }) {
  const [query, setQuery] = useState(defaultQuery);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const ready = query.trim().length >= 2;
  const show = open && ready;

  useEffect(() => {
    if (!ready) {
      setItems([]);
      setLoading(false);
      setActive(-1);
      return;
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      fetch(`/api/search/suggest/?q=${encodeURIComponent(query.trim())}`, { signal: ctrl.signal })
        .then(async (res) => {
          const data = (await res.json()) as { items?: Suggestion[] };
          if (!ctrl.signal.aborted) {
            setItems(data.items ?? []);
            setActive(-1);
          }
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setItems([]);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }, 220);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, ready]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!show) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, items.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, -1));
    } else if (event.key === "Escape") {
      setOpen(false);
    } else if (event.key === "Enter" && active >= 0 && items[active]) {
      event.preventDefault();
      window.location.href = items[active].href;
    }
  }

  return (
    <div ref={boxRef} className="relative w-full">
      <form action="/arama/" method="get" role="search">
        <input
          name="q"
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Ürün adı, kodu veya kategori ile arayın..."
          role="combobox"
          aria-expanded={show}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          className="h-12 w-full rounded-md border border-[#cfd6e0] bg-white pr-14 pl-4 text-sm outline-none transition focus:border-[#2f6bff]"
        />
        <button
          type="submit"
          className="absolute top-1 right-1 flex h-10 w-11 items-center justify-center rounded bg-navy text-white hover:bg-navy-deep"
          aria-label="Ara"
        >
          <Search className="size-4" />
        </button>
      </form>

      {show ? (
        <div className="absolute top-[calc(100%+6px)] right-0 left-0 z-50 overflow-hidden rounded-md border border-[#e5e7eb] bg-white shadow-[0_10px_28px_rgba(15,23,42,0.12)]">
          <ul id={listId} role="listbox" className="max-h-[340px] overflow-auto py-1">
            {loading && items.length === 0 ? (
              <li className="px-4 py-3 text-[13px] text-[#6b7280]">Aranıyor…</li>
            ) : null}
            {!loading && items.length === 0 ? (
              <li className="px-4 py-3 text-[13px] text-[#6b7280]">Sonuç bulunamadı</li>
            ) : null}
            {items.map((item, index) => (
              <li key={item.id} role="option" aria-selected={index === active}>
                <a
                  href={item.href}
                  onMouseEnter={() => setActive(index)}
                  className={`flex items-center gap-3 px-3 py-2 ${index === active ? "bg-[#f3f6fb]" : "bg-white"}`}
                >
                  <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded bg-[#f8fafc]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.image} alt="" className="max-h-9 max-w-9 object-contain" />
                  </span>
                  <span className="min-w-0 truncate text-[13px] font-semibold text-[#1f2937]">{item.label}</span>
                </a>
              </li>
            ))}
          </ul>
          {items.length > 0 ? (
            <p className="border-t border-[#eef2f6] px-3 py-2.5 text-[11px] leading-relaxed text-[#6b7280]">
              En fazla 10 adet sonuç gösteriliyor, daha etkili sonuç için aramanızı daraltmanız önerilmektedir.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
