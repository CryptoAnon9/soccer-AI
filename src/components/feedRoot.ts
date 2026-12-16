"use client";

import { createContext, type RefObject } from "react";

/**
 * The feed column a clip lives in: its scroll box (so a clip can tell when it's on screen inside it)
 * and whether that column is the tab you're looking at (clips in the hidden tab never play).
 */
export const FeedRoot = createContext<{ root: RefObject<HTMLDivElement | null>; active: boolean } | null>(null);
