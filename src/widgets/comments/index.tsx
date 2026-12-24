import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  Crosshair,
  GripVertical,
  LocateFixed,
  MessageSquare,
  MousePointer2,
  Plus,
  Save,
  Download,
  Upload,
  FileJson,
  X,
} from "lucide-react";
import {
  createCommentAnchor,
  findCommentElement,
  sameCommentView,
  useComments,
} from "../../features/commenting";
import {
  exportComments,
  commentAnchorLabel,
  parseCommentFile,
  type CommentFile,
  type CommentAnchor,
  type PrototypeComment,
} from "../../entities/comment";
import { SearchInput } from "../../shared/ui";
import { CommentView, commentDate, screenLabel } from "./comment-view";
import "./styles.css";

type Pin = {
  id: string;
  x: number;
  y: number;
  number: number;
  fixed: boolean;
  status: "saved" | "draft";
};
const isUI = (element: Element | null) =>
  !!element?.closest("[data-comment-ui]");
const mobilePanel = () => window.matchMedia("(max-width: 1100px)").matches;
function fixedAnchor(element: HTMLElement) {
  for (
    let node: HTMLElement | null = element;
    node;
    node = node.parentElement
  ) {
    if (getComputedStyle(node).position === "fixed") return true;
  }
  return false;
}
function pointVisible(
  element: HTMLElement,
  x: number,
  y: number,
  fixed: boolean,
) {
  if (x < 12 || x > innerWidth - 12) return false;
  if (fixed && (y < 12 || y > innerHeight - 8)) return false;
  for (
    let parent = element.parentElement;
    parent && parent !== document.body;
    parent = parent.parentElement
  ) {
    const style = getComputedStyle(parent);
    const rect = parent.getBoundingClientRect();
    if (
      /(auto|scroll|hidden|clip)/.test(style.overflowX) &&
      (x < rect.left || x > rect.right)
    )
      return false;
    if (
      /(auto|scroll|hidden|clip)/.test(style.overflowY) &&
      (y < rect.top || y > rect.bottom)
    )
      return false;
  }
  return true;
}
export function Comments() {
  const {
    store,
    draft,
    setDraft,
    panelOpen,
    setPanelOpen,
    placing,
    setPlacing,
    selectedId,
    setSelectedId,
    snapshot,
    restore,
    commit,
    error,
    retrySave,
    importComments,
  } = useComments();
  const [isMobile, setIsMobile] = useState(mobilePanel);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 1100px)");
    const update = () => setIsMobile(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const [query, setQuery] = useState("");
  const [pins, setPins] = useState<Pin[]>([]);
  const pinElements = useRef(new Map<string, HTMLButtonElement>());
  const [pinsVisible, setPinsVisible] = useState(false);
  const [hover, setHover] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [locationMessage, setLocationMessage] = useState("");
  const [navigating, setNavigating] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const toolbar = useRef<HTMLButtonElement>(null);
  const focusAfterSave = useRef(false);
  const compose = useRef<HTMLTextAreaElement>(null);
  const blockedClick = useRef(0);
  const blockedClickTarget = useRef<EventTarget | null>(null);
  const navigationToken = useRef(0);
  const placementFocus = useRef(0);
  const selected =
    store.comments.find((comment) => comment.id === selectedId) ?? null;
  const commentCount = store.comments.length;
  const fileInput = useRef<HTMLInputElement>(null);
  const importSequence = useRef(0);
  const [importPreview, setImportPreview] = useState<{
    name: string;
    file: CommentFile;
  } | null>(null);
  const [transferMessage, setTransferMessage] = useState("");
  const [transferError, setTransferError] = useState("");
  const toolbarWrap = useRef<HTMLDivElement>(null);
  const [toolbarPos, setToolbarPos] = useState<{ x: number; y: number } | null>(
    () => {
      try {
        const raw = window.sessionStorage.getItem("vivi-tasks-review-toolbar-pos");
        if (!raw) return null;
        const parsed = JSON.parse(raw) as { x?: unknown; y?: unknown };
        if (typeof parsed.x === "number" && typeof parsed.y === "number") {
          return { x: parsed.x, y: parsed.y };
        }
      } catch {
        return null;
      }
      return null;
    },
  );
  const [draggingToolbar, setDraggingToolbar] = useState(false);
  const dragState = useRef<{
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const clampToolbarPos = useCallback((x: number, y: number) => {
    const el = toolbarWrap.current;
    const width = el?.offsetWidth ?? 210;
    const height = el?.offsetHeight ?? 48;
    const pad = 8;
    return {
      x: Math.max(pad, Math.min(window.innerWidth - width - pad, x)),
      y: Math.max(pad, Math.min(window.innerHeight - height - pad, y)),
    };
  }, []);

  useEffect(() => {
    if (!toolbarPos) return;
    const onResize = () => {
      setToolbarPos((current) =>
        current ? clampToolbarPos(current.x, current.y) : null,
      );
    };
    window.addEventListener("resize", onResize);
    const observer = new ResizeObserver(onResize);
    observer.observe(document.documentElement);
    return () => {
      window.removeEventListener("resize", onResize);
      observer.disconnect();
    };
  }, [toolbarPos, clampToolbarPos]);

  const startToolbarDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    const el = toolbarWrap.current;
    if (!el) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = el.getBoundingClientRect();
    dragState.current = {
      pointerId: event.pointerId,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
    };
    setDraggingToolbar(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveToolbarDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    const state = dragState.current;
    if (!state || state.pointerId !== event.pointerId) return;
    event.preventDefault();
    const next = clampToolbarPos(
      event.clientX - state.offsetX,
      event.clientY - state.offsetY,
    );
    setToolbarPos(next);
  };

  const endToolbarDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    const state = dragState.current;
    if (!state || state.pointerId !== event.pointerId) return;
    dragState.current = null;
    setDraggingToolbar(false);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      return;
    }
    const next = clampToolbarPos(
      event.clientX - state.offsetX,
      event.clientY - state.offsetY,
    );
    setToolbarPos(next);
    try {
      window.sessionStorage.setItem(
        "vivi-tasks-review-toolbar-pos",
        JSON.stringify(next),
      );
    } catch {
      return;
    }
  };
  const begin = useCallback(() => {
    setSelectedId(null);
    setPinsVisible(true);
    setPlacing(true);
    setLocationMessage("");
    setPanelOpen(false);
    cancelAnimationFrame(placementFocus.current);
    placementFocus.current = requestAnimationFrame(() => {
      const main = document.querySelector<HTMLElement>("main");
      const active = document.activeElement;
      if (
        active &&
        active !== document.body &&
        !active.contains(main) &&
        !toolbar.current?.contains(active)
      )
        return;
      main?.focus({ preventScroll: true });
    });
  }, [setSelectedId, setPlacing, setPanelOpen]);
  useEffect(() => {
    if (!placing) cancelAnimationFrame(placementFocus.current);
  }, [placing]);
  useEffect(() => () => cancelAnimationFrame(placementFocus.current), []);
  const locate = useCallback(
    async (anchor: CommentAnchor) => {
      const token = ++navigationToken.current;
      setLocationMessage("");
      setNavigating(true);
      await restore(anchor.context);
      if (token !== navigationToken.current) return;
      let target: HTMLElement | null = null;
      for (let attempt = 0; attempt < 8; attempt++) {
        target = findCommentElement(anchor);
        if (target) break;
        await new Promise((resolve) => setTimeout(resolve, 70));
        if (token !== navigationToken.current) return;
      }
      if (target) {
        target.scrollIntoView({
          block: "center",
          inline: "nearest",
          behavior: "instant",
        });
        target.classList.remove("review-anchor-flash");
        void target.offsetWidth;
        target.classList.add("review-anchor-flash");
        window.setTimeout(
          () => target?.classList.remove("review-anchor-flash"),
          1100,
        );
        setLocationMessage(
          mobilePanel()
            ? "Место найдено. Закройте панель, чтобы увидеть метку на макете."
            : "Место комментария выделено на макете.",
        );
      } else {
        setLocationMessage(
          "Это место не найдено в текущем представлении. Комментарий сохранён в списке.",
        );
      }
      setNavigating(false);
    },
    [restore],
  );
  const openComment = useCallback(
    (comment: PrototypeComment) => {
      setPinsVisible(true);
      setSelectedId(comment.id);
      setPanelOpen(true);
      setPlacing(false);
      setLocationMessage("");
      void locate(comment.anchor);
    },
    [setSelectedId, setPanelOpen, setPlacing, locate],
  );
  useEffect(() => {
    document.documentElement.classList.toggle("comments-panel-open", panelOpen);
    document.documentElement.classList.toggle("comment-placement", placing);
    return () => {
      document.documentElement.classList.remove(
        "comments-panel-open",
        "comment-placement",
      );
    };
  }, [panelOpen, placing]);
  useEffect(() => {
    if (!panelOpen && focusAfterSave.current) {
      focusAfterSave.current = false;
      toolbar.current?.focus({ preventScroll: true });
    }
  }, [panelOpen]);
  useLayoutEffect(() => {
    if (panelOpen && !panel.current?.contains(document.activeElement))
      panel.current?.focus({ preventScroll: true });
  }, [panelOpen]);
  useEffect(() => {
    if (panelOpen && draft && !selectedId)
      compose.current?.focus({ preventScroll: true });
  }, [panelOpen, !!draft, selectedId]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const editable = target?.closest(
        'input,textarea,[contenteditable="true"]',
      );
      if (event.key === "Escape" && (placing || panelOpen)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (placing) {
          setPlacing(false);
          setHover(null);
        } else {
          setPanelOpen(false);
          toolbar.current?.focus({ preventScroll: true });
        }
      } else if (
        event.key.toLowerCase() === "c" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !editable &&
        !isUI(target)
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (placing) setPlacing(false);
        else begin();
      } else if (
        placing &&
        ["Enter", " "].includes(event.key) &&
        !isUI(target) &&
        !editable
      ) {
        const rect = target.getBoundingClientRect();
        const anchor = createCommentAnchor(
          target,
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
          snapshot(),
        );
        if (anchor) {
          event.preventDefault();
          event.stopImmediatePropagation();
          setDraft((current) => ({ anchor, text: current?.text ?? "" }));
          setPlacing(false);
          setPanelOpen(true);
          setSelectedId(null);
          setHover(null);
          blockedClick.current = performance.now() + 500;
          blockedClickTarget.current = event.target;
        }
      }
      if (panelOpen && mobilePanel() && event.key === "Tab" && panel.current) {
        const nodes = [
          ...panel.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled),input,textarea,[tabindex="0"]',
          ),
        ].filter((node) => node.getClientRects().length);
        const first = nodes[0],
          last = nodes.at(-1);
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === panel.current)
        ) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", close, true);
    return () => document.removeEventListener("keydown", close, true);
  }, [
    placing,
    panelOpen,
    begin,
    snapshot,
    setDraft,
    setPlacing,
    setPanelOpen,
    setSelectedId,
  ]);
  useEffect(() => {
    let frame = 0;
    const place = (event: MouseEvent | PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target || isUI(target) || !placing || event.button !== 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const anchor = createCommentAnchor(
        target,
        event.clientX,
        event.clientY,
        snapshot(),
      );
      if (!anchor) return;
      if (event.type === "pointerup") {
        blockedClick.current = performance.now() + 450;
        blockedClickTarget.current = event.target;
      }
      setDraft((current) => ({ anchor, text: current?.text ?? "" }));
      setSelectedId(null);
      setPlacing(false);
      setPanelOpen(true);
      setHover(null);
    };
    const down = (event: PointerEvent) => {
      if (placing && !isUI(event.target as Element) && event.button === 0) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    const up = (event: PointerEvent) => {
      if ((event.target as Element)?.closest(":disabled")) place(event);
    };
    const click = (event: MouseEvent) => {
      if (isUI(event.target as Element)) return;
      if (
        blockedClick.current > performance.now() &&
        blockedClickTarget.current === event.target
      ) {
        blockedClick.current = 0;
        blockedClickTarget.current = null;
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      place(event);
    };
    const move = (event: PointerEvent) => {
      if (!placing) return;
      if (isUI(event.target as Element)) {
        setHover(null);
        return;
      }
      event.stopPropagation();
      cancelAnimationFrame(frame);
      const target = (event.target as Element)?.closest<HTMLElement>(
        "[data-comment-anchor], [data-anchor]",
      );
      frame = requestAnimationFrame(() => {
        if (!target) {
          setHover(null);
          return;
        }
        const rect = target.getBoundingClientRect();
        setHover({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
        });
      });
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("click", click, true);
    document.addEventListener("pointermove", move, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("click", click, true);
      document.removeEventListener("pointermove", move, true);
    };
  }, [placing, snapshot, setDraft, setSelectedId, setPlacing, setPanelOpen]);
  useEffect(() => {
    if (!placing) setHover(null);
    if (!pinsVisible && !placing) {
      setPins([]);
      return;
    }
    let frame = 0;
    let motionFrame = 0;
    const observed = new Set<Element>();
    const observe = (element: Element) => {
      if (observed.has(element)) return;
      observed.add(element);
      sizes.observe(element);
    };
    const measure = () => {
      for (const element of observed) {
        if (element.isConnected) continue;
        sizes.unobserve(element);
        observed.delete(element);
      }
      const context = snapshot();
      const next: Pin[] = [];
      const collect = (
        anchor: CommentAnchor,
        id: string,
        number: number,
        status: Pin["status"],
      ) => {
        if (!sameCommentView(anchor.context, context, anchor.containerId))
          return;
        const element = findCommentElement(anchor);
        if (!element) return;
        observe(element);
        const rect = element.getBoundingClientRect();
        const x = rect.left + rect.width * anchor.x,
          y = rect.top + rect.height * anchor.y;
        const fixed = fixedAnchor(element);
        if (pointVisible(element, x, y, fixed))
          next.push({
            id,
            x: x + (fixed ? 0 : window.scrollX),
            y: y + (fixed ? 0 : window.scrollY),
            fixed,
            number,
            status,
          });
      };
      for (const comment of store.comments)
        collect(comment.anchor, comment.id, comment.number, "saved");
      if (draft && !selectedId) collect(draft.anchor, "draft", 0, "draft");
      for (const pin of next) {
        const node = pinElements.current.get(`${pin.status}:${pin.id}`);
        if (!node) continue;
        node.style.left = `${pin.x}px`;
        node.style.top = `${pin.y}px`;
        node.style.position = pin.fixed ? "fixed" : "absolute";
      }
      setPins((current) =>
        current.length === next.length &&
        current.every((pin, index) => {
          const item = next[index];
          return (
            pin.id === item.id &&
            pin.status === item.status &&
            pin.number === item.number &&
            pin.fixed === item.fixed
          );
        })
          ? current
          : next,
      );
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const shell = document.querySelector(".app-shell");
    const mutations = new MutationObserver(schedule),
      sizes = new ResizeObserver(measure);
    const followMotion = () => {
      measure();
      motionFrame = shell
        ?.getAnimations({ subtree: true })
        .some((animation) => animation.playState === "running")
        ? requestAnimationFrame(followMotion)
        : 0;
    };
    const startMotion = () => {
      if (!motionFrame) motionFrame = requestAnimationFrame(followMotion);
    };
    if (shell) {
      mutations.observe(shell, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["hidden", "style", "data-state", "class"],
      });
      observe(shell);
      shell.querySelectorAll("main, .sidebar").forEach(observe);
      shell.addEventListener("transitionrun", startMotion);
      shell.addEventListener("animationstart", startMotion);
    }
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(motionFrame);
      shell?.removeEventListener("transitionrun", startMotion);
      shell?.removeEventListener("animationstart", startMotion);
      mutations.disconnect();
      sizes.disconnect();
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
    };
  }, [
    store.comments,
    draft,
    panelOpen,
    placing,
    selectedId,
    snapshot,
    pinsVisible,
  ]);
  const normalized = query.trim().toLocaleLowerCase("ru-RU");
  const comments = store.comments
    .filter(
      (comment) =>
        !normalized ||
        `${comment.number} ${commentAnchorLabel(comment.anchor)} ${comment.text}`
          .toLocaleLowerCase("ru-RU")
          .includes(normalized),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const back = () => {
    setSelectedId(null);
    setLocationMessage("");
    navigationToken.current++;
    setNavigating(false);
  };
  const download = () => {
    setTransferError("");
    try {
      const text = exportComments(store);
      const url = URL.createObjectURL(
        new Blob([text], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `vivi-comments-${new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Moscow" }).format(new Date())}.json`;
      link.hidden = true;
      link.dataset.commentUi = "true";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setTransferMessage(
        "JSON подготовлен для скачивания. В него включены сохранённые комментарии и их привязки.",
      );
    } catch {
      setTransferError(
        "Не удалось подготовить файл. Комментарии остаются в браузере — попробуйте ещё раз.",
      );
    }
  };
  const readFile = async (file: File | undefined) => {
    if (!file) return;
    const sequence = ++importSequence.current;
    setTransferError("");
    setTransferMessage("");
    setImportPreview(null);
    try {
      const parsed = parseCommentFile(await file.text());
      if (sequence !== importSequence.current) return;
      setImportPreview({ name: file.name, file: parsed });
    } catch (reason) {
      if (sequence === importSequence.current)
        setTransferError(
          reason instanceof Error
            ? reason.message
            : "Не удалось прочитать файл. Текущие данные не изменены.",
        );
    }
  };
  return (
    <>
      {placing && hover && (
        <div
          className="review-hover"
          aria-hidden="true"
          style={{
            left: hover.x,
            top: hover.y,
            width: hover.width,
            height: hover.height,
          }}
        />
      )}
      <div className="review-pins" data-comment-ui="true">
        {pins.map((pin) => (
          <button
            key={`${pin.status}:${pin.id}`}
            ref={(node) => {
              const key = `${pin.status}:${pin.id}`;
              if (node) pinElements.current.set(key, node);
              else pinElements.current.delete(key);
            }}
            className={`review-pin ${pin.status}${selectedId === pin.id ? " selected" : ""}`}
            aria-label={
              pin.status === "draft"
                ? "Место нового комментария"
                : `Открыть комментарий ${pin.number}`
            }
            title={
              pin.status === "draft"
                ? "Новый комментарий"
                : `Комментарий #${pin.number}`
            }
            style={{
              left: pin.x,
              top: pin.y,
              position: pin.fixed ? "fixed" : "absolute",
            }}
            onClick={() =>
              pin.status === "draft"
                ? setPanelOpen(true)
                : openComment(
                    store.comments.find((comment) => comment.id === pin.id)!,
                  )
            }
          >
            {pin.status === "draft" ? <Plus size={16} /> : pin.number}
          </button>
        ))}
      </div>
      <div
        ref={toolbarWrap}
        className={`review-toolbar${draggingToolbar ? " is-dragging" : ""}`}
        style={
          toolbarPos
            ? {
                left: `${toolbarPos.x}px`,
                top: `${toolbarPos.y}px`,
                right: "auto",
                bottom: "auto",
              }
            : undefined
        }
        data-comment-ui="true"
        aria-label="Инструменты комментариев"
      >
        <button
          type="button"
          className="review-drag-handle"
          aria-label="Переместить панель комментариев"
          title="Перетащить панель комментариев"
          onPointerDown={startToolbarDrag}
          onPointerMove={moveToolbarDrag}
          onPointerUp={endToolbarDrag}
          onPointerCancel={endToolbarDrag}
          onDoubleClick={() => {
            setToolbarPos(null);
            try {
              window.sessionStorage.removeItem("vivi-tasks-review-toolbar-pos");
            } catch {
              return;
            }
          }}
        >
          <GripVertical size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          ref={toolbar}
          className={panelOpen ? "active" : ""}
          aria-label="Комментарии к макету"
          aria-expanded={panelOpen}
          aria-controls="review-panel"
          onClick={() => {
            setPanelOpen(!panelOpen);
            setPlacing(false);
          }}
        >
          <MessageSquare size={18} />
          <span>Комментарии</span>
        </button>
        <button
          type="button"
          className={`review-count ${pinsVisible ? "active" : ""}`}
          aria-label="Показать метки комментариев"
          aria-pressed={pinsVisible}
          onClick={() => {
            setPinsVisible(!pinsVisible);
            setPlacing(false);
            setPanelOpen(false);
          }}
        >
          <b>{commentCount}</b>
        </button>
        <span className="review-toolbar-divider" />
        <button
          type="button"
          className={placing ? "active" : ""}
          aria-label={
            placing
              ? "Завершить размещение комментариев"
              : "Оставить комментарий"
          }
          aria-pressed={placing}
          title="Оставить комментарий · C"
          onClick={() => {
            if (placing) setPlacing(false);
            else if (draft) {
              back();
              setPanelOpen(true);
            } else begin();
          }}
        >
          {placing ? <MousePointer2 size={18} /> : <Plus size={19} />}
        </button>
      </div>
      {placing && (
        <div className="review-placement-hint" data-comment-ui="true">
          <Crosshair size={16} />
          <span>Нажмите на место для комментария</span>
          <button
            aria-label="Отменить размещение комментария"
            onClick={() => setPlacing(false)}
          >
            Esc <X size={14} />
          </button>
        </div>
      )}
      <aside
        hidden={!panelOpen}
        id="review-panel"
        className="review-panel"
        data-comment-ui="true"
        ref={panel}
        tabIndex={-1}
        aria-label="Комментарии к макету"
        role={isMobile ? "dialog" : "region"}
        aria-modal={isMobile || undefined}
      >
        <header className="review-panel-header">
          <div>
            <MessageSquare size={18} />
            <h2>Комментарии</h2>
            <span>{commentCount}</span>
          </div>
          <button
            className="review-icon-button"
            aria-label="Закрыть комментарии"
            onClick={() => {
              setPanelOpen(false);
              setPlacing(false);
              toolbar.current?.focus({ preventScroll: true });
            }}
          >
            <X size={19} />
          </button>
        </header>
        <div className="review-storage-note">
          <span className="review-local-dot" />
          Сохранение в этом браузере
          <small>Для передачи комментариев выгрузите JSON.</small>
        </div>
        <div className="review-transfer">
          <button onClick={download} disabled={!commentCount}>
            <Download size={15} />
            Выгрузить JSON
          </button>
          <button onClick={() => fileInput.current?.click()}>
            <Upload size={15} />
            Импортировать
          </button>
          <input
            ref={fileInput}
            hidden
            type="file"
            accept=".json,application/json"
            aria-label="Файл комментариев JSON"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              void readFile(file);
            }}
          />
        </div>
        {error && (
          <div className="review-error" role="alert">
            <p>{error}</p>
            <button onClick={retrySave}>Повторить сохранение</button>
          </div>
        )}
        <div className="review-panel-body">
          {transferError && (
            <div className="review-transfer-error" role="alert">
              {transferError}
              <button
                className="review-icon-button"
                aria-label="Закрыть ошибку импорта"
                onClick={() => setTransferError("")}
              >
                <X size={14} />
              </button>
            </div>
          )}
          {transferMessage && (
            <p className="review-transfer-notice" role="status">
              {transferMessage}
              <button
                className="review-icon-button"
                aria-label="Закрыть сообщение о файле"
                onClick={() => setTransferMessage("")}
              >
                <X size={14} />
              </button>
            </p>
          )}
          {importPreview && (
            <div
              className="review-import-preview"
              aria-label="Проверка импорта"
            >
              <div>
                <FileJson size={18} />
                <h3>Импорт комментариев</h3>
              </div>
              <p className="review-import-name">{importPreview.name}</p>
              <p>Комментариев в файле: {importPreview.file.comments.length}.</p>
              <p>
                Текущие комментарии и черновики будут удалены. Вместо них
                загрузятся комментарии из файла.
              </p>
              <div className="review-form-actions">
                <button onClick={() => setImportPreview(null)}>Отмена</button>
                <button
                  className="primary"
                  onClick={() => {
                    importComments(importPreview.file.comments);
                    setTransferMessage(
                      `Список заменён. Загружено комментариев: ${importPreview.file.comments.length}.`,
                    );
                    setImportPreview(null);
                    setQuery("");
                    setSelectedId(null);
                    setPlacing(false);
                  }}
                >
                  Импортировать
                </button>
              </div>
            </div>
          )}
          {selected ? (
            <CommentView
              key={selected.id}
              comment={selected}
              onBack={back}
              onLocate={() => {
                void locate(selected.anchor);
              }}
              locationMessage={
                navigating ? "Ищем место на макете…" : locationMessage
              }
            />
          ) : draft ? (
            <div className="review-new-comment">
              <div className="review-comment-navigation">
                <h3>Новый комментарий</h3>
                <button
                  className="review-icon-button"
                  aria-label="Отменить новый комментарий"
                  onClick={() => setDraft(null)}
                >
                  <X size={17} />
                </button>
              </div>
              <button
                className="review-location"
                onClick={() => {
                  void locate(draft.anchor);
                }}
              >
                <LocateFixed size={16} />
                <span>{commentAnchorLabel(draft.anchor)}</span>
              </button>
              {locationMessage && (
                <p className="review-location-message" role="status">
                  {locationMessage}
                </p>
              )}
              <form
                className="review-editor"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!draft.text.trim()) return;
                  const id = crypto.randomUUID();
                  commit({
                    type: "create",
                    id,
                    anchor: draft.anchor,
                    text: draft.text,
                    at: new Date().toISOString(),
                  });
                  setDraft(null);
                  setSelectedId(null);
                  setPinsVisible(true);
                  focusAfterSave.current = true;
                  setPanelOpen(false);
                  setQuery("");
                }}
              >
                <label>
                  Комментарий
                  <textarea
                    ref={compose}
                    aria-label="Текст нового комментария"
                    placeholder="Что нужно изменить?"
                    required
                    value={draft.text}
                    onChange={(event) =>
                      setDraft({ ...draft, text: event.target.value })
                    }
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        (event.ctrlKey || event.metaKey)
                      ) {
                        event.preventDefault();
                        event.currentTarget.form?.requestSubmit();
                      }
                    }}
                  />
                </label>
                <div className="review-form-actions">
                  <button className="primary" disabled={!draft.text.trim()}>
                    <Save size={15} />
                    Сохранить комментарий
                  </button>
                </div>
              </form>
              <button
                className="review-text-button review-reposition"
                onClick={begin}
              >
                <Crosshair size={15} />
                Выбрать другое место
              </button>
              <p className="review-muted">
                Черновик сохраняется в браузере. В JSON попадут сохранённые
                комментарии. Ctrl / ⌘ + Enter — сохранить.
              </p>
            </div>
          ) : (
            <>
              <div className="review-list-controls">
                <button className="review-add-button" onClick={begin}>
                  <Plus size={16} />
                  Новый комментарий
                </button>
                <SearchInput
                  label="Поиск по комментариям"
                  value={query}
                  onChange={setQuery}
                />
              </div>
              {comments.length ? (
                <div className="review-comment-list">
                  {comments.map((comment) => (
                    <button
                      className="review-comment-row"
                      key={comment.id}
                      onClick={() => openComment(comment)}
                    >
                      <div className="review-row-heading">
                        <span className="review-number">#{comment.number}</span>
                        <time dateTime={comment.updatedAt}>
                          {commentDate(comment.updatedAt)}
                        </time>
                      </div>
                      <p>{comment.text}</p>
                      <span className="review-row-location">
                        {screenLabel(comment)} ·{" "}
                        {commentAnchorLabel(comment.anchor)}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="review-empty">
                  <MessageSquare size={32} />
                  <h3>
                    {normalized ? "Ничего не найдено" : "Комментариев пока нет"}
                  </h3>
                  <p>
                    {normalized
                      ? "Попробуйте другое слово или очистите поиск."
                      : "Нажмите «Новый комментарий» и выберите место на макете."}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
        <footer className="review-panel-footer">
          JSON сохраняет тексты, экраны и привязки к элементам.
        </footer>
      </aside>
    </>
  );
}
