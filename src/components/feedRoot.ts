"use client";

import { createContext, type RefObject } from "react";

/** The feed's own scroll box, so clips can tell when they're on screen inside it. */
export const FeedRoot = createContext<RefObject<HTMLDivElement | null> | null>(null);
