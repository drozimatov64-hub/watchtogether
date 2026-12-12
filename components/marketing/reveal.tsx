"use client";
import { motion, type HTMLMotionProps } from "framer-motion";
import { createElement } from "react";

/** Subtle scroll-in animation. Respects prefers-reduced-motion via the global CSS rule. */
export function Reveal({
  children,
  delay = 0,
  className,
  as = "div",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "li";
}) {
  const props: HTMLMotionProps<"div"> = {
    initial: { opacity: 0, y: 16 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: "-60px" },
    transition: { duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] },
    className,
  };
  const Comp = as === "li" ? motion.li : motion.div;
  return createElement(Comp as typeof motion.div, props, children);
}
