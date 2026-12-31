import * as React from "react"
import { cn } from "cn"

/*
 * One field style for every text box in Publik: white on the paper, a warm hairline that darkens on hover,
 * a blue edge and a soft blue halo when you type. 16px text on phones so
 * iOS does not zoom, 15px from sm up.
 */
const fieldClass =
  "w-full min-w-0 rounded-lg border border-field-border bg-field text-[16px] leading-[22px] text-foreground shadow-[inset_0_1px_2px_rgb(15_29_54/0.04)] transition-[border-color,box-shadow] outline-none placeholder:text-muted-foreground hover:border-field-border-hover focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/15 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/15 sm:text-[15px]"

/** the same look for a box that holds a field plus buttons (comment box,
 *  follow box): it lights up while anything inside has focus */
const fieldShellClass =
  "rounded-lg border border-field-border bg-field shadow-[inset_0_1px_2px_rgb(15_29_54/0.04)] transition-[border-color,box-shadow] hover:border-field-border-hover focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/15 focus-within:hover:border-ring"

/** heights: md 38px for rows of small settings, default 44px for forms */
const fieldSizes = {
  default: "h-11 px-3.5",
  md: "h-[38px] px-3",
} as const

/** iPhones give date and time fields a width of their own, wider than the form, until their own look is off. No display here: theirs is what keeps the text in the middle */
const dateField = "max-w-full appearance-none text-left"
const dateTypes = ["date", "time"]

function Input({
  className,
  type,
  size = "default",
  ...props
}: Omit<React.ComponentProps<"input">, "size"> & { size?: keyof typeof fieldSizes }) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        fieldClass,
        fieldSizes[size],
        type && dateTypes.includes(type) && dateField,
        "file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export { Input, fieldClass, fieldShellClass, fieldSizes }
