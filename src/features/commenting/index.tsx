import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  applyCommentCommand,
  commentAnchorLabel,
  replaceComments,
  type PrototypeComment,
  emptyCommentStore,
  loadLocalComments,
  saveLocalComments,
  type CommentAnchor,
  type CommentCommand,
  type CommentContext,
  type CommentDraft,
} from "../../entities/comment";
import {
  ReviewLayerContext,
  ViewStateRegistry,
  type RegisterViewState,
  type ViewParticipant,
} from "../../shared/lib/view-state";

interface Screen {
  screenId: string;
  values: Record<string, string>;
}
interface ScreenParticipant {
  read: () => Screen;
  restore: (state: Record<string, string>) => void;
}
interface Registration {
  registerScreen: (screen: ScreenParticipant) => () => void;
  snapshot: () => CommentContext;
  restore: (context: CommentContext) => Promise<void>;
}
const RegistrationContext = createContext<Registration | null>(null);
function useSessionState() {
  const [initial] = useState(loadLocalComments);
  const [store, setStore] = useState(initial.data.store ?? emptyCommentStore());
  const [draft, setDraft] = useState<CommentDraft | null>(initial.data.draft);
  const [pendingDrafts, setPendingDrafts] = useState(
    initial.data.pendingDrafts,
  );
  useEffect(() => {
    if (!draft && pendingDrafts.length) {
      setDraft(pendingDrafts[0]);
      setPendingDrafts((current) => current.slice(1));
    }
  }, [draft, pendingDrafts]);
  const [error, setError] = useState<string | null>(initial.error);
  const lastSaved = useRef(JSON.stringify(initial.data));
  useEffect(() => {
    const data = { store, draft, pendingDrafts };
    const serialized = JSON.stringify(data);
    if (lastSaved.current === serialized) return;
    const nextError = saveLocalComments(data);
    if (!nextError) lastSaved.current = serialized;
    setError(nextError);
  }, [store, draft, pendingDrafts]);
  const commit = useCallback(
    (command: CommentCommand) =>
      setStore((current) => applyCommentCommand(current, command)),
    [],
  );
  return {
    store,
    draft,
    setDraft,
    importComments: (incoming: PrototypeComment[]) => {
      setPendingDrafts([]);
      setDraft(null);
      setStore(replaceComments(incoming));
    },
    error,
    commit,
    retrySave: () => {
      const data = { store, draft, pendingDrafts };
      const nextError = saveLocalComments(data);
      if (!nextError) lastSaved.current = JSON.stringify(data);
      setError(nextError);
    },
  };
}
function useCommentSession() {
  const data = useSessionState();
  const [panelOpen, setPanelOpen] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  return {
    ...data,
    panelOpen,
    setPanelOpen,
    placing,
    setPlacing,
    selectedId,
    setSelectedId,
  };
}
const SessionContext = createContext<ReturnType<
  typeof useCommentSession
> | null>(null);
export function CommentProvider({ children }: { children: ReactNode }) {
  const session = useCommentSession();
  const screen = useRef<ScreenParticipant | null>(null);
  const scopes = useRef(new Map<string, ViewParticipant>());
  const pending = useRef<Record<string, Record<string, string>> | null>(null);
  const restoreGeneration = useRef(0);
  const registerScope = useCallback<RegisterViewState>((key, participant) => {
    scopes.current.set(key, participant);
    const saved = pending.current?.[key];
    if (saved)
      queueMicrotask(() => {
        if (scopes.current.get(key) === participant) participant.restore(saved);
      });
    return () => {
      if (scopes.current.get(key) === participant) scopes.current.delete(key);
    };
  }, []);
  const [registration] = useState<Registration>(() => ({
    registerScreen: (participant) => {
      screen.current = participant;
      return () => {
        if (screen.current === participant) screen.current = null;
      };
    },
    snapshot: () => {
      const current = screen.current?.read() ?? {
        screenId: "tasks",
        values: {},
      };
      return structuredClone({
        ...current,
        scopes: Object.fromEntries(
          [...scopes.current].map(([key, participant]) => [
            key,
            participant.read(),
          ]),
        ),
      });
    },
    restore: async (context) => {
      const generation = ++restoreGeneration.current;
      const layout = () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
      pending.current = context.scopes;
      screen.current?.restore(context.values);
      await layout();
      if (restoreGeneration.current !== generation) return;
      const parentScope = (key: string) =>
        /^(tasks-board|app-shell):/.test(key);
      for (const [key, participant] of scopes.current)
        if (parentScope(key) && context.scopes[key])
          participant.restore(context.scopes[key]);
      await layout();
      if (restoreGeneration.current !== generation) return;
      for (let pass = 0; pass < 2; pass++) {
        for (const [key, participant] of scopes.current)
          if (!parentScope(key) && context.scopes[key])
            participant.restore(context.scopes[key]);
        await layout();
        if (restoreGeneration.current !== generation) return;
      }
      pending.current = null;
    },
  }));
  return (
    <RegistrationContext.Provider value={registration}>
      <ViewStateRegistry.Provider value={registerScope}>
        <ReviewLayerContext.Provider
          value={session.panelOpen || session.placing}
        >
          <SessionContext.Provider value={session}>
            {children}
          </SessionContext.Provider>
        </ReviewLayerContext.Provider>
      </ViewStateRegistry.Provider>
    </RegistrationContext.Provider>
  );
}
export function useComments() {
  const value = useContext(SessionContext);
  const registration = useContext(RegistrationContext);
  if (!value || !registration)
    throw new Error("Comments require CommentProvider");
  return { ...value, ...registration };
}
export function useCommentScreen(
  state: Screen,
  restore: (values: Record<string, string>) => void,
) {
  const registration = useContext(RegistrationContext);
  const current = useRef({ state, restore });
  current.current = { state, restore };
  useEffect(
    () =>
      registration?.registerScreen({
        read: () => current.current.state,
        restore: (values) => current.current.restore(values),
      }),
    [registration],
  );
}
function anchorText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent?.trim() ?? "";
  if (!(node instanceof HTMLElement)) return "";
  if (node.matches("[hidden], [aria-hidden='true'], .sr-only, script, style"))
    return "";
  if (!node.getClientRects().length) return "";
  if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement)
    return node.value;
  if (node instanceof HTMLSelectElement)
    return node.selectedOptions[0]?.textContent?.trim() ?? "";
  return [...node.childNodes].map(anchorText).filter(Boolean).join(" ");
}

export function createCommentAnchor(
  element: Element,
  x: number,
  y: number,
  context: CommentContext,
): CommentAnchor | null {
  const target =
    element.closest<HTMLElement>("[data-comment-anchor], [data-anchor]") ??
    document.querySelector<HTMLElement>("main");
  if (!target || !target.getClientRects().length) return null;
  const rect = target.getBoundingClientRect();
  const elementId = target.dataset.commentAnchor ?? target.dataset.anchor;
  if (!elementId || !rect.width || !rect.height) return null;
  const container = target.parentElement?.closest<HTMLElement>("[data-anchor]");
  const label =
    target.dataset.commentLabel ??
    target.getAttribute("aria-label") ??
    (target.querySelector("h2,h3")
      ? anchorText(target.querySelector("h2,h3")!)
      : undefined) ??
    ([...target.childNodes].map(anchorText).filter(Boolean).join(" · ") ||
      "Макет");
  return {
    projectId: "vivi-tasks",
    versionId: "phase-2",
    screenId: context.screenId,
    elementId,
    containerId: container?.dataset.anchor ?? null,
    label: commentAnchorLabel({ elementId, label }).slice(0, 100),
    x: Math.max(0, Math.min(1, (x - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (y - rect.top) / rect.height)),
    context,
  };
}
export function findCommentElement(anchor: CommentAnchor): HTMLElement | null {
  const root = anchor.containerId
    ? document.querySelector(
        `[data-anchor="${CSS.escape(anchor.containerId)}"]`,
      )
    : document;
  if (!root) return null;
  const selector = `[data-comment-anchor="${CSS.escape(anchor.elementId)}"], [data-anchor="${CSS.escape(anchor.elementId)}"]`;
  return (
    [...root.querySelectorAll<HTMLElement>(selector)].find(
      (element) =>
        element.getClientRects().length > 0 && !element.closest("[hidden]"),
    ) ?? null
  );
}
export function sameCommentView(
  saved: CommentContext,
  current: CommentContext,
  containerId?: string | null,
) {
  if (saved.screenId !== current.screenId) return false;
  if (
    Object.entries(saved.values).some(
      ([key, value]) => current.values[key] !== value,
    )
  )
    return false;
  return Object.entries(saved.scopes).every(([key, value]) => {
    if (
      containerId &&
      !key.startsWith(containerId) &&
      !key.startsWith("tasks-board:")
    )
      return true;
    const now = current.scopes[key];
    return (
      !!now &&
      Object.entries(value).every(
        ([name, text]) =>
          (key === "app-shell:sidebar" && name === "collapsed") ||
          now[name] === text,
      )
    );
  });
}
