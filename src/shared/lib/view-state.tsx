import { createContext, useContext, useEffect, useRef } from "react";
type State = Record<string, string>;
export interface ViewParticipant {
  read: () => State;
  restore: (state: State) => void;
}
export type RegisterViewState = (
  key: string,
  participant: ViewParticipant,
) => () => void;
export const ViewStateRegistry = createContext<RegisterViewState | null>(null);
export const SurfaceScope = createContext("page");
export const ReviewLayerContext = createContext(false);
export function useViewState(
  key: string,
  state: State,
  restore: (state: State) => void,
) {
  const register = useContext(ViewStateRegistry);
  const latest = useRef({ state, restore });
  latest.current = { state, restore };
  useEffect(
    () =>
      register?.(key, {
        read: () => latest.current.state,
        restore: (value) => latest.current.restore(value),
      }),
    [key, register],
  );
}
