'use client';

import { useState, useRef } from 'react';

interface HoverTooltipProps {
  children: React.ReactNode;
  label: string;
  className?: string;
}

/**
 * Tooltip that escapes overflow/clip containers by using `position: fixed`.
 * The tooltip position is calculated on mouse-enter from the trigger element's
 * bounding rect so it always renders above the viewport stack, no matter how
 * deeply the trigger is nested inside `overflow-hidden` or scrollable parents
 * (e.g. table cells, cards).
 */
export function HoverTooltip({ children, label, className = '' }: HoverTooltipProps) {
  const [show, setShow] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const ref = useRef<HTMLSpanElement>(null);

  function onEnter() {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    setPos({ top: rect.top + rect.height / 2, left: rect.right + 8 });
    setShow(true);
  }
  function onLeave() { setShow(false); }

  return (
    <span
      ref={ref}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      className={`inline-flex items-center cursor-default ${className}`}
    >
      {children}
      {show && (
        <span
          style={{
            position: 'fixed',
            top: pos.top,
            left: pos.left,
            transform: 'translateY(-50%)',
            zIndex: 10000,
          }}
          className="pointer-events-none w-max max-w-[260px] rounded-lg bg-gray-900 text-white px-2.5 py-1.5 text-xs shadow-xl"
        >
          {label}
        </span>
      )}
    </span>
  );
}
