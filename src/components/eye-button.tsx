"use client";

import { useEffect, useRef, useState } from "react";

const KEY = "ocultos";

function readHidden(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

/**
 * Ojo para mostrar u ocultar los importes de una tarjeta del inicio.
 * Se recuerda en este dispositivo. Oculta los números de la tarjeta donde está.
 */
export function EyeButton({ id }: { id: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const value = readHidden().includes(id);
    // Lee la preferencia guardada en este dispositivo después de montar.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHidden(value);
  }, [id]);

  useEffect(() => {
    const card = ref.current?.closest("section");
    if (card) card.dataset.oculto = hidden ? "1" : "0";
  }, [hidden]);

  function toggle() {
    const next = !hidden;
    setHidden(next);
    const list = readHidden().filter((x) => x !== id);
    localStorage.setItem(KEY, JSON.stringify(next ? [...list, id] : list));
  }

  return (
    <button
      ref={ref}
      type="button"
      onClick={toggle}
      aria-pressed={hidden}
      aria-label={hidden ? "Mostrar importes" : "Ocultar importes"}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-accent-soft"
    >
      {hidden ? (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.8 9.8 0 0 1 12 5c5 0 9 4.5 10 7a13 13 0 0 1-3 4.1M6.1 6.1C3.9 7.6 2.5 9.8 2 12c1 2.5 5 7 10 7a9.7 9.7 0 0 0 4.2-.9" />
        </svg>
      ) : (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7S3 14.5 2 12z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      )}
    </button>
  );
}
