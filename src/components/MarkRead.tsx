"use client";

import { useEffect } from "react";
import { markActivityRead } from "@/app/actions";

/** Marks the inbox read once the person has seen it (after the page renders). */
export default function MarkRead() {
  useEffect(() => {
    const t = setTimeout(() => markActivityRead(), 1500);
    return () => clearTimeout(t);
  }, []);
  return null;
}
