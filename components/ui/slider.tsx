"use client";
import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

export const Slider = React.forwardRef<React.ElementRef<typeof SliderPrimitive.Root>, React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root> & { thumbLabel?: string }>(
  ({ className, thumbLabel, ...props }, ref) => (
    <SliderPrimitive.Root ref={ref} className={cn("group relative flex h-5 w-full touch-none select-none items-center", className)} {...props}>
      <SliderPrimitive.Track className="relative h-1 w-full grow overflow-hidden rounded-full bg-white/15 transition-[height] group-hover:h-1.5">
        <SliderPrimitive.Range className="absolute h-full bg-accent" />
      </SliderPrimitive.Track>
      {(props.value ?? props.defaultValue ?? [0]).map((_, i) => (
        <SliderPrimitive.Thumb
          key={i}
          aria-label={thumbLabel}
          className="block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent group-hover:scale-110"
        />
      ))}
    </SliderPrimitive.Root>
  ),
);
Slider.displayName = "Slider";
