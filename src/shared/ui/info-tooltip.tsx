import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";

export function InfoTooltip({ label, text }: { label: string; text: string }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0, below: false });
  const trigger = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = () => {
    if (timer.current) clearTimeout(timer.current);
    setOpen(true);
  };

  const hide = () => {
    timer.current = setTimeout(() => setOpen(false), 160);
  };

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(360, window.innerWidth - 24);
      const height = content.current?.getBoundingClientRect().height ?? 100;
      const below = rect.top < height + 12;
      setPosition({
        left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
        top: below
          ? Math.min(rect.bottom + 8, window.innerHeight - height - 12)
          : rect.top - 8,
        below,
      });
    };
    const dismiss = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const outside = (event: PointerEvent) => {
      if (
        !trigger.current?.contains(event.target as Node) &&
        !content.current?.contains(event.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    document.addEventListener("keydown", dismiss, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      document.removeEventListener("keydown", dismiss, true);
    };
  }, [open]);

  return (
    <span className="info-tooltip">
      <button
        ref={trigger}
        type="button"
        className="info-trigger"
        aria-label={`Подробнее: ${label}`}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={() => setOpen(false)}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        <Info size={14} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <span
            ref={content}
            id={tooltipId}
            role="tooltip"
            className="tooltip-content"
            onMouseEnter={show}
            onMouseLeave={hide}
            style={{
              left: position.left,
              top: position.top,
              transform: position.below ? "none" : "translateY(-100%)",
            }}
          >
            {text}
          </span>,
          document.body,
        )}
    </span>
  );
}
