"use client"

import * as React from "react"
import { cn } from "cn"
import { CalendarIcon } from "lucide-react"
import { Calendar } from "@/components/ui/calendar"
import { fieldClass, fieldSizes, Input } from "@/components/ui/input"
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { clockOf, minutesOf, readTime } from "@/lib/clock-time"

/*
 * Fields for a day and a time. With a mouse: a month to pick from, and a list
 * of times that can be typed into as well. With a finger, the phone's own
 * pickers, which are better there than anything drawn on a page. Values are
 * the same as the browser's own fields: "2027-06-05" and "19:00", or "".
 */

const MOUSE = "(pointer: fine)"
const watch = (then: () => void) => {
  const query = window.matchMedia(MOUSE)
  query.addEventListener("change", then)
  return () => query.removeEventListener("change", then)
}
/** the server draws the computer's field; a phone swaps it as the page wakes */
const useMouse = () => React.useSyncExternalStore(watch, () => window.matchMedia(MOUSE).matches, () => true)

type FieldProps = {
  id?: string
  value: string
  onChange: (value: string) => void
  size?: keyof typeof fieldSizes
  className?: string
  "aria-label"?: string
}

const pad = (n: number) => String(n).padStart(2, "0")
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
/** noon, so no change of clocks moves it to another day */
const dateOf = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : undefined)

/** `min`: the first day that can be picked, "2027-06-05" */
function DateField({ id, value, onChange, min, size = "default", className, ...aria }: FieldProps & { min?: string }) {
  const mouse = useMouse()
  const [open, setOpen] = React.useState(false)
  if (!mouse) return <Input id={id} type="date" size={size} value={value} min={min} onChange={(e) => onChange(e.target.value)} className={cn("px-3", className)} {...aria} />
  const date = dateOf(value)
  const first = min ? dateOf(min) : undefined
  const said = date?.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" }).replace(",", "")
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          className={cn(fieldClass, fieldSizes[size], "flex items-center justify-between gap-2 px-3 text-left data-open:border-ring data-open:ring-3 data-open:ring-ring/15", className)}
          {...aria}
          {...(aria["aria-label"] && said && { "aria-label": `${aria["aria-label"]}, ${said}` })}
        >
          <span className={cn("truncate", !said && "text-muted-foreground")}>{said ?? "Pick a date"}</span>
          <CalendarIcon className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.6} aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent aria-label="Pick a date">
        <Calendar
          mode="single"
          autoFocus
          selected={date}
          defaultMonth={date ?? first}
          startMonth={first}
          disabled={first && { before: first }}
          onSelect={(d) => {
            // pressing the day that's picked already keeps it
            if (d) onChange(dayOf(d))
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

const STEP = 30
const DAY = 24 * 60
const long = (minutes: number) => [minutes >= 60 && `${Math.floor(minutes / 60)} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(" ")

/** `after`: the time it follows, "19:00"; the list starts there and says how long each makes it. `none`: the choice that empties the field */
function TimeField({ id, value, onChange, after, none, size = "default", className, ...aria }: FieldProps & { after?: string; none?: string }) {
  const mouse = useMouse()
  const [open, setOpen] = React.useState(false)
  // what's being typed, until it's a time
  const [typed, setTyped] = React.useState<string | null>(null)
  const [at, setAt] = React.useState(-1)
  const field = React.useRef<HTMLInputElement>(null)
  const list = React.useId()
  const box = React.useRef<HTMLDivElement>(null)
  const opened = React.useRef(false)
  // the marked time stays in sight: in the middle as the list opens, then only as far as needed.
  // A frame later, when the list has its place and height. Only the list scrolls, never the page
  React.useEffect(() => {
    if (!open) {
      opened.current = false
      return
    }
    const frame = requestAnimationFrame(() => {
      const row = document.getElementById(`${list}-${at}`)
      const el = box.current
      if (!row || !el) return
      const top = row.offsetTop
      const bottom = top + row.offsetHeight
      if (!opened.current) el.scrollTop = (top + bottom - el.clientHeight) / 2
      else if (top < el.scrollTop) el.scrollTop = top - 4
      else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom + 4 - el.clientHeight
      opened.current = true
    })
    return () => cancelAnimationFrame(frame)
  }, [open, at, list])
  if (!mouse) return <Input id={id} type="time" size={size} value={value} onChange={(e) => onChange(e.target.value)} className={cn("px-3", className)} {...aria} />

  const start = after ? minutesOf(after) : null
  const times = Array.from({ length: DAY / STEP - (start == null ? 0 : 1) }, (_, n) => {
    const long = start == null ? 0 : (n + 1) * STEP
    return { time: clockOf(start == null ? n * STEP : start + long), long }
  })
  const choices = [...(none && value ? [{ time: "", long: 0 }] : []), ...times]
  const now = minutesOf(value)
  /** the one it says, or the nearest before it */
  const nearest = () => {
    if (now == null) return start == null ? choices.findIndex((c) => c.time === "19:00") : 0
    const from = (m: number) => (start == null ? m : (m - start - 1 + DAY) % DAY)
    return choices.reduce((best, c, n) => (c.time && from(minutesOf(c.time)!) <= from(now) ? n : best), 0)
  }
  const show = () => {
    if (open) return
    setAt(nearest())
    setOpen(true)
  }
  const pick = (time: string) => {
    setTyped(null)
    onChange(time)
    setOpen(false)
  }
  /** what was typed counts if it's a time; otherwise the field shows what it had */
  const settle = () => {
    if (typed == null) return
    const time = typed.trim() ? readTime(typed) : none ? "" : null
    if (time != null && time !== value) onChange(time)
    setTyped(null)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <input
          ref={field}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? list : undefined}
          aria-activedescendant={open && at >= 0 ? `${list}-${at}` : undefined}
          aria-autocomplete="none"
          autoComplete="off"
          value={typed ?? value}
          placeholder={none ? undefined : "19:00"}
          className={cn(fieldClass, fieldSizes[size], "px-3 tabular-nums", className)}
          {...aria}
          onFocus={(e) => e.currentTarget.select()}
          onClick={show}
          onChange={(e) => {
            setTyped(e.target.value)
            setAt(-1)
            const time = readTime(e.target.value)
            const n = time ? choices.findIndex((c) => c.time === time) : -1
            if (n >= 0) setAt(n)
          }}
          onBlur={() => {
            settle()
            setOpen(false)
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault()
              if (!open) return show()
              setTyped(null)
              setAt((n) => (n < 0 ? nearest() : Math.min(choices.length - 1, Math.max(0, n + (e.key === "ArrowDown" ? 1 : -1)))))
            } else if (e.key === "Enter") {
              // the first Enter settles the field, it doesn't send the form
              if (!open && typed == null) return
              e.preventDefault()
              if (typed != null || at < 0) {
                settle()
                setOpen(false)
              } else pick(choices[at].time)
            }
          }}
        />
      </PopoverAnchor>
      <PopoverContent
        ref={box}
        className="max-h-[min(264px,var(--radix-popover-content-available-height))] w-(--radix-popover-trigger-width) min-w-[176px] overflow-y-auto p-1"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => field.current?.contains(e.target as Node) && e.preventDefault()}
      >
        <div id={list} role="listbox" aria-label="Times">
          {choices.map((c, n) => (
            <div
              key={c.time || "none"}
              id={`${list}-${n}`}
              role="option"
              aria-selected={c.time === value}
              // pressing keeps the field focused, so it doesn't settle first
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(c.time)}
              className={cn(
                "flex h-9 cursor-default items-center justify-between gap-4 rounded-lg px-2.5 text-[14px] tabular-nums select-none hover:bg-tonal",
                n === at && "bg-tonal",
                c.time === value && "font-semibold"
              )}
            >
              {c.time || none}
              {c.long > 0 && <span className="text-[13px] font-normal text-muted-foreground">{long(c.long)}</span>}
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export { DateField, TimeField }
