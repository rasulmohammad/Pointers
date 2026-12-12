// A list whose rows glide to their new place when the order changes.
// The motion is CSS (View Transitions). JavaScript only starts the transition.
// Without browser support, or with reduced motion, the list updates at once.

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";

type DocWithTransitions = Document & {
  startViewTransition?: (update: () => void) => { finished: Promise<void> };
};

export interface ReorderListProps<T> {
  items: readonly T[];
  getKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  className?: string;
  /** Accessible name of the list. */
  label: string;
}

/** View transition names must be unique CSS identifiers. */
export function transitionName(key: string): string {
  return `row-${key.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
}

export function sameOrder<T>(a: readonly T[], b: readonly T[], getKey: (item: T) => string): boolean {
  return a.length === b.length && a.every((item, i) => getKey(item) === getKey(b[i]));
}

function canAnimate(): boolean {
  if (typeof document === "undefined") return false;
  if (!(document as DocWithTransitions).startViewTransition) return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function ReorderList<T>({ items, getKey, renderItem, className, label }: ReorderListProps<T>) {
  const [shown, setShown] = useState(items);
  const shownRef = useRef(items);
  const getKeyRef = useRef(getKey);
  getKeyRef.current = getKey;

  useEffect(() => {
    const update = () => {
      shownRef.current = items;
      setShown(items);
    };
    if (sameOrder(shownRef.current, items, getKeyRef.current) || !canAnimate()) {
      update();
      return;
    }
    (document as DocWithTransitions).startViewTransition!(() => flushSync(update));
  }, [items]);

  return (
    <ul className={className} aria-label={label}>
      {shown.map((item) => {
        const key = getKey(item);
        return (
          <li key={key} style={{ viewTransitionName: transitionName(key) } as CSSProperties}>
            {renderItem(item)}
          </li>
        );
      })}
    </ul>
  );
}
