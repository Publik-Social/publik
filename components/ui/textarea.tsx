import * as React from "react"
import { cn } from "cn"
import { fieldClass } from "@/components/ui/input"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(fieldClass, "flex field-sizing-content min-h-[66px] px-3.5 py-[11px]", className)}
      {...props}
    />
  )
}

export { Textarea }
