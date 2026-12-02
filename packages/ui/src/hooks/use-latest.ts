import { useEffect, useLayoutEffect, useRef } from "react";

const useCommitEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** The latest committed value for callbacks registered outside React. */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useCommitEffect(() => {
    ref.current = value;
  }, [value]);
  return ref;
}
