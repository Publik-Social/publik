import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

/*
 * Every button in Publik comes from here (buttons and fields review,
 * 2026-12-21). Three sizes, one radius, one type size per size:
 *   sm  32px  in lists and rows (Follow back, Accept, Send a reply)
 *   md  38px  page actions (header, settings rows, Save)
 *   lg  44px  whole-width form buttons (log in, set up)
 * Variants:
 *   default    the one main action on a screen: solid ink
 *   secondary  everything else: a see-through tint of the ink with a faint
 *              edge, so it adapts to white cards and the paper alike
 *   outline    a white button with a hairline, for use on tinted ground
 *   ghost      text only, a tone on hover (toolbars, "Reply")
 *   destructive  tonal red
 *   link       a text link that behaves like a button
 */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] duration-150 outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/35 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-45 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-action text-action-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.10),0_1px_2px_rgb(15_29_54/0.18)] hover:bg-action-hover",
        secondary:
          "border-tonal-edge bg-tonal text-foreground hover:bg-tonal-hover aria-expanded:bg-tonal-hover",
        outline:
          "border-field-border bg-field text-foreground hover:border-field-border-hover hover:bg-tonal/60 aria-expanded:bg-tonal/60",
        ghost:
          "text-ink-2 hover:bg-tonal hover:text-foreground aria-expanded:bg-tonal aria-expanded:text-foreground",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/16 focus-visible:ring-destructive/25 dark:bg-destructive/20 dark:hover:bg-destructive/30",
        link: "text-highlight underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-[38px] gap-1.5 px-4 text-[14.5px] has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-6 gap-1 rounded-md px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-3.5 text-[13.5px] has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5 [&_svg:not([class*='size-'])]:size-[15px]",
        lg: "h-11 gap-2 px-5 text-[15px]",
        icon: "size-[38px]",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
