"use client"

import * as React from "react"
import { cn } from "cn"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { DayPicker } from "react-day-picker"
import { enGB } from "react-day-picker/locale"
import { buttonVariants } from "@/components/ui/button"

/** A month to pick a day from. Weeks start on Monday, as everywhere in Publik. */
function Calendar({ className, classNames, ...props }: React.ComponentProps<typeof DayPicker>) {
  const step = cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "aria-disabled:pointer-events-none aria-disabled:opacity-30")
  return (
    <DayPicker
      locale={enGB}
      showOutsideDays
      className={cn("p-3", className)}
      classNames={{
        months: "relative",
        nav: "absolute inset-x-0 top-0 flex items-center justify-between",
        button_previous: step,
        button_next: step,
        month_caption: "flex h-8 items-center justify-center",
        caption_label: "text-[15px] font-semibold",
        month_grid: "mt-2 border-collapse",
        weekday: "h-8 w-9 text-[13px] font-normal text-muted-foreground",
        day: "p-0 text-center",
        day_button:
          "flex size-9 items-center justify-center rounded-lg text-[14px] tabular-nums transition-colors outline-none hover:bg-tonal focus-visible:ring-3 focus-visible:ring-ring/35",
        today: "[&>button]:font-semibold [&>button]:text-highlight",
        selected: "[&>button]:bg-action [&>button]:font-medium [&>button]:text-action-foreground [&>button]:hover:bg-action-hover",
        outside: "text-muted-foreground/60",
        disabled: "[&>button]:pointer-events-none [&>button]:opacity-35",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) => (orientation === "left" ? <ChevronLeftIcon className="size-4" /> : <ChevronRightIcon className="size-4" />),
      }}
      {...props}
    />
  )
}

export { Calendar }
