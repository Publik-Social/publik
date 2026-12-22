/** An on/off setting: a real checkbox (form value "1"), drawn as a switch. */
export function SwitchRow({
  name,
  checked,
  disabled = false,
  onChange,
  title,
  description,
  plain = false,
}: {
  name: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
  title: string;
  description: string;
  /** a row between hairlines, as in Settings, instead of a box */
  plain?: boolean;
}) {
  return (
    <label
      className={`flex items-start justify-between gap-4 ${plain ? "py-1" : `rounded-(--r-media) border px-4 py-3 transition-colors ${disabled ? "" : "hover:bg-muted/40"}`} ${disabled ? "opacity-60" : "cursor-pointer"}`}
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{description}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        name={name}
        value="1"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <SwitchTrack />
    </label>
  );
}

/** The switch as it's drawn: put it after a `peer` checkbox. */
export function SwitchTrack() {
  return (
    <span
      aria-hidden
      className="relative mt-0.5 h-6 w-10 shrink-0 rounded-full bg-muted-foreground/75 transition-colors peer-checked:bg-action peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-4 dark:peer-checked:after:bg-background"
    />
  );
}
