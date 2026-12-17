"use client";

import { useEffect, useRef } from "react";
import { Notice } from "@/features/account/ui";

/**
 * The result of the last decision. The page keeps its scroll position after
 * a button press, so this brings the message into view. It runs after every
 * render on purpose: the same message twice in a row must show twice.
 */
export function ReviewNotice({ tone, text }: { tone: "success" | "error" | "info"; text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "center" });
    ref.current?.focus({ preventScroll: true });
  });
  return (
    <Notice tone={tone} innerRef={ref}>
      {text}
    </Notice>
  );
}
