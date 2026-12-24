import { useContext, useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { ReviewLayerContext } from "../lib/view-state";

export function Drawer({
  title,
  subtitle,
  children,
  onClose,
  anchorId,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  onClose: () => void;
  anchorId?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reviewLayer = useContext(ReviewLayerContext);
  const reviewLayerRef = useRef(reviewLayer);
  reviewLayerRef.current = reviewLayer;
  useEffect(() => {
    const active = document.activeElement as HTMLElement;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    const handler = (e: KeyboardEvent) => {
      if ((e.target as Element)?.closest?.("[data-comment-ui]")) return;
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && !reviewLayerRef.current) {
        const nodes = ref.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]',
        );
        if (!nodes?.length) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (
          e.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === ref.current)
        ) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.body.style.overflow = old;
      document.removeEventListener("keydown", handler);
      active?.focus();
    };
  }, [onClose]);
  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="drawer task-drawer-panel"
        ref={ref}
        role="dialog"
        aria-modal={!reviewLayer}
        data-comment-anchor={anchorId ?? `drawer:${title}`}
        data-comment-label={title}
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-header">
          <div className="drawer-header-text">
            <h2>{title}</h2>
            {subtitle && <div className="drawer-subtitle">{subtitle}</div>}
          </div>
          <button
            type="button"
            className="drawer-close-btn"
            aria-label="Закрыть"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export {
  KitNavigationIcon,
  type KitNavigationName,
} from "./kit-navigation-icon";
export { Select, type SelectOption } from "./select";
export { DateInput } from "./date-input";
export { SearchInput } from "./search-input";
export { InfoTooltip } from "./info-tooltip";
