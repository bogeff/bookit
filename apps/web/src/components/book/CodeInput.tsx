"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { glow } from "@/lib/ns";

/**
 * Six single-digit boxes for an SMS code: auto-advance, Backspace steps back,
 * pasting the whole code fills every box, and `onComplete` fires the moment the
 * last digit lands.
 *
 * The digits are held as an array in local state and mirrored into a ref. A
 * keystroke builds the next array from `digitsRef`, never from the render
 * closure: typing six characters faster than React re-renders would otherwise
 * read a stale array, and because the value travels upward as a joined string a
 * stale read silently collapses the code back to one digit.
 *
 * The same interaction exists inline inside `LoginModal` for 2FA. It is not
 * shared yet because that component is at 100% line coverage and extracting it
 * would mean rewriting its tests — tracked as Backlog IMP-29.
 */

const pad = (value: string, length: number) =>
  Array.from({ length }, (_, i) => value[i] ?? "");

export function CodeInput({
  value,
  onChange,
  onComplete,
  length = 6,
  disabled = false,
  error = false,
  autoFocus = false,
  label,
}: {
  value: string;
  onChange: (code: string) => void;
  onComplete?: (code: string) => void;
  length?: number;
  disabled?: boolean;
  error?: boolean;
  autoFocus?: boolean;
  label?: string;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const [digits, setDigits] = useState<string[]>(() => pad(value, length));
  const digitsRef = useRef(digits);

  // Follow the parent when it sets a different code — typically clearing it
  // after a failed attempt. Comparing the joined forms keeps a half-typed code
  // (which joins shorter than the array) from being clobbered on every render.
  useEffect(() => {
    if (digitsRef.current.join("") === value) return;
    const next = pad(value, length);
    digitsRef.current = next;
    setDigits(next);
  }, [value, length]);

  useEffect(() => {
    if (autoFocus && !disabled) refs.current[0]?.focus();
  }, [autoFocus, disabled]);

  // On error the boxes are cleared upstream; put the caret back on the first
  // one so the customer can simply retype.
  useEffect(() => {
    if (error && !disabled) refs.current[0]?.focus();
  }, [error, disabled]);

  const commit = useCallback(
    (next: string[]) => {
      digitsRef.current = next;
      setDigits(next);
      const code = next.join("");
      onChange(code);
      if (next.every((d) => d !== "")) onComplete?.(code);
    },
    [onChange, onComplete],
  );

  function handleChange(index: number, raw: string) {
    if (!/^\d*$/.test(raw)) return;
    const digit = raw.slice(-1);
    const next = [...digitsRef.current];
    next[index] = digit;
    if (digit && index < length - 1) refs.current[index + 1]?.focus();
    commit(next);
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent) {
    if (e.key === "Backspace" && !digitsRef.current[index] && index > 0) {
      refs.current[index - 1]?.focus();
      return;
    }
    if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      refs.current[index - 1]?.focus();
    }
    if (e.key === "ArrowRight" && index < length - 1) {
      e.preventDefault();
      refs.current[index + 1]?.focus();
    }
  }

  function handlePaste(e: React.ClipboardEvent) {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (!text) return;
    e.preventDefault();
    refs.current[Math.min(text.length, length - 1)]?.focus();
    commit(pad(text, length));
  }

  return (
    <div
      role="group"
      aria-label={label}
      onPaste={handlePaste}
      className="grid justify-center gap-2"
      style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 52px))` }}
    >
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={1}
          value={digit}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          disabled={disabled}
          aria-label={`${i + 1} / ${length}`}
          aria-invalid={error || undefined}
          className={`h-[56px] w-full rounded-[13px] border bg-field p-0 text-center font-jetbrains text-2xl font-semibold text-ink outline-none transition-[border-color,box-shadow] duration-150 focus:border-accent-2 focus:shadow-[0_0_0_4px_rgb(232_8_25/calc(.18*var(--ns-glow)))] disabled:cursor-not-allowed disabled:opacity-60 ${
            error
              ? "border-[rgb(255_74_87/.65)]"
              : digit
                ? "border-[rgb(255_74_87/.55)]"
                : "border-line/[.14]"
          }`}
          style={digit && !error ? { boxShadow: `0 0 18px -6px ${glow(0.7)}` } : undefined}
        />
      ))}
    </div>
  );
}
