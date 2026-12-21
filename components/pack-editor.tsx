import { deletePackAction, savePackAction } from "@/app/actions";
import { ActorAvatar } from "@/components/actor-avatar";
import { cleanName } from "@/components/person-row";
import type { StarterPack } from "@/lib/starter-packs";

type Candidate = { handle: string; name: string | null; avatar?: string | null; about?: string | null; inPack: boolean };

const field =
  "w-full rounded-lg border border-input bg-transparent px-3 text-[16px] outline-none transition focus:border-ring focus:ring-3 focus:ring-ring/30 sm:text-[14.5px]";

/**
 * Make or edit one of her packs: a title, a line on what it's for, then
 * tick people she follows (each with an optional line on why), and paste
 * anyone else's address. Plain form, no client code.
 */
export function PackEditor({ pack, candidates, error }: { pack?: StarterPack; candidates: Candidate[]; error?: string }) {
  return (
    <div className="flex flex-col gap-8">
      <form action={savePackAction} className="flex flex-col gap-6">
        {pack && <input type="hidden" name="slug" value={pack.slug} />}
        <label className="flex flex-col gap-1.5">
          <span className="text-[14px] font-medium">Title</span>
          <input name="title" required maxLength={120} defaultValue={pack?.title} placeholder="Writers I read every week" className={`${field} h-[40px]`} />
          {error === "title" && <span className="text-[13.5px] text-destructive">Give your pack a title.</span>}
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[14px] font-medium">What it&rsquo;s for</span>
          <textarea
            name="description"
            rows={2}
            maxLength={500}
            defaultValue={pack?.description ?? ""}
            placeholder="One or two sentences on who these people are and why follow them."
            className={`${field} py-2 leading-snug`}
          />
        </label>

        <fieldset className="flex flex-col">
          <legend className="text-[14px] font-medium">People</legend>
          <p className="mt-1 text-[13.5px] text-muted-foreground">
            Tick the people to include. A short line on each helps others decide.
          </p>
          {candidates.length === 0 ? (
            <p className="py-4 text-[14.5px] text-muted-foreground">You don&rsquo;t follow anyone yet. Add addresses below.</p>
          ) : (
            <ul className="mt-3 max-h-[60vh] divide-y overflow-y-auto rounded-lg border px-3">
              {candidates.map((c) => {
                const shown = cleanName(c.name) ?? c.handle.split("@")[1];
                return (
                  <li key={c.handle} className="flex items-start gap-3 py-3">
                    <input
                      type="checkbox"
                      name="person"
                      value={c.handle}
                      defaultChecked={c.inPack}
                      aria-label={`Include ${shown}`}
                      className="mt-2.5 size-4 shrink-0 accent-[var(--primary)]"
                    />
                    <ActorAvatar src={c.avatar} name={shown} handle={c.handle} size={32} />
                    <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <span className="flex min-w-0 items-baseline gap-2 leading-tight">
                        <span className="truncate text-[14.5px] font-semibold">{shown}</span>
                        <span className="truncate text-[13px] text-muted-foreground">{c.handle}</span>
                      </span>
                      {c.name && <input type="hidden" name={`name:${c.handle}`} value={c.name} />}
                      <input
                        name={`about:${c.handle}`}
                        defaultValue={c.about ?? ""}
                        maxLength={200}
                        placeholder="Why follow them (optional)"
                        aria-label={`Why follow ${shown}`}
                        className={`${field} h-[34px] text-[15px] sm:text-[13.5px]`}
                      />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </fieldset>

        <label className="flex flex-col gap-1.5">
          <span className="text-[14px] font-medium">Add someone else</span>
          <textarea
            name="more"
            rows={3}
            placeholder={"@name@mastodon.social\n@someone@their.site"}
            className={`${field} py-2 font-mono text-[14px] leading-snug sm:text-[13px]`}
          />
          <span className="text-[13px] text-muted-foreground">One address per line. You don&rsquo;t need to follow them yourself.</span>
        </label>

        <div className="flex items-center gap-3">
          <button type="submit" className="h-10 rounded-lg bg-primary px-4 text-[14.5px] font-medium text-primary-foreground transition hover:opacity-90">
            {pack ? "Save pack" : "Make pack"}
          </button>
          <a href={pack ? `/packs/${pack.slug}` : "/packs"} className="text-[14px] text-muted-foreground hover:text-foreground">
            Cancel
          </a>
        </div>
      </form>

      {pack && (
        <form action={deletePackAction} className="border-t pt-5">
          <input type="hidden" name="slug" value={pack.slug} />
          <button type="submit" className="h-8 rounded-lg border px-3 text-[13.5px] text-ink-2 transition-colors hover:border-destructive hover:text-destructive">
            Delete this pack
          </button>
          <span className="ml-3 text-[13px] text-muted-foreground">Its link stops working. Nobody is unfollowed.</span>
        </form>
      )}
    </div>
  );
}
