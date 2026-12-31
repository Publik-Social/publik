import { redirect } from "next/navigation";
import { savePreferenceAction } from "@/app/actions";
import { MutedList } from "@/components/muted-list";
import { Rows, Section, rowHelp, rowTitle } from "@/components/setting-parts";
import { InstantChoice, InstantSwitch, ReadLanguages } from "@/components/setting-controls";
import { SettingsShell } from "@/components/settings-shell";
import { isAuthed } from "@/lib/auth";
import { approvalSwitch, countFollowRequests } from "@/lib/follow-requests";
import { aiOn, foundNow, searchOn, trainingRefused } from "@/lib/found";
import { readLanguages } from "@/lib/languages";
import { listMuted } from "@/lib/muted";
import { defaultVisibility } from "@/lib/privacy";
import { showSensitive } from "@/lib/sensitive";
import { canSuggest, suggestMe } from "@/lib/suggest";

export const metadata = { title: "Privacy and reading" };

/** Settings > Privacy and reading: who sees her posts, and what she sees. Everything here saves at once. */
export default async function PrivacyPage() {
  if (!(await isAuthed())) redirect("/login");
  const waiting = countFollowRequests();
  return (
    <SettingsShell current="privacy">
      <Section title="Your posts">
        <Rows>
          <InstantChoice
            title="Who sees new posts"
            options={[
              ["private", "Followers"],
              ["public", "Everyone"],
            ]}
            help={{
              private: "Your followers only. Visitors to your page see your header and bio, and anything you make public. You can still choose for each post.",
              public: "Your page and anyone who finds your posts. You can still choose for each post.",
            }}
            initial={defaultVisibility()}
            save={savePreferenceAction.bind(null, "audience")}
          />
          <InstantSwitch
            title="Approve new followers"
            help="Anyone can follow you right away."
            helpOn={waiting > 0 ? `Requests wait in Activity until you answer. ${waiting} waiting now.` : "Requests wait in Activity until you answer. People who already follow you stay."}
            initial={approvalSwitch()}
            save={savePreferenceAction.bind(null, "locked")}
            confirmOff={
              waiting > 0
                ? { text: `${waiting === 1 ? "One person is" : `${waiting} people are`} waiting in Activity. Turning this off accepts ${waiting === 1 ? "them" : "them all"}.`, yes: "Turn off and accept", no: "Keep it on" }
                : undefined
            }
          />
          {canSuggest() && (
            <InstantSwitch
              title="Suggest me to other people on Publik"
              help="Your full username goes in the “People on Publik” starter pack, so others can find and follow you. publik.social keeps the list, and anyone can see it."
              helpOn="publik.social adds you to the “People on Publik” starter pack once they’ve had a look. Turn this off and you’re taken out."
              initial={suggestMe()}
              save={savePreferenceAction.bind(null, "suggest_me")}
            />
          )}
        </Rows>
      </Section>
      <Section title="Being found">
        <Rows>
          <InstantSwitch
            title="Let search engines show my page"
            help="We ask search engines to leave your page out. What they already show can take months to go. Anyone can still open your link."
            helpOn={`Google and other search engines can show what you post for everyone. Google may also use it in its AI answers. ${foundNow()}`}
            initial={searchOn()}
            save={savePreferenceAction.bind(null, "found_search")}
          />
          <InstantSwitch
            title="Let AI assistants use my page in answers"
            help="We ask them not to. Google’s AI answers have their own setting, in Google Search Console."
            helpOn="Assistants like ChatGPT and Claude can quote and link to what you post for everyone."
            initial={aiOn()}
            save={savePreferenceAction.bind(null, "found_ai")}
          />
          <InstantSwitch
            title="Ask AI companies not to train on my posts"
            help="We don’t ask, so AI companies may train on what you post for everyone. Publik never does."
            helpOn="We ask AI companies to stay away. Several large ones say they listen, others may not."
            initial={trainingRefused()}
            save={savePreferenceAction.bind(null, "found_training")}
          />
        </Rows>
      </Section>
      <Section title="What you see">
        <Rows>
          <InstantSwitch
            title="Show sensitive posts"
            help="Posts with a content warning stay out of your feed. Replies and mentions to you still come through, folded."
            helpOn="Posts with a content warning show in your feed, blurred until you tap Show."
            initial={showSensitive()}
            save={savePreferenceAction.bind(null, "show_sensitive")}
          />
          <ReadLanguages initial={readLanguages()} save={savePreferenceAction.bind(null, "read_languages")} />
          <div id="muted" className="flex scroll-mt-24 flex-col gap-2 py-3.5">
            <span>
              <span className={rowTitle}>Muted and blocked</span>
              <span className={rowHelp}>Muted people are hidden from your feed and don&rsquo;t know it. Blocked people can&rsquo;t follow you.</span>
            </span>
            <MutedList people={listMuted()} />
          </div>
        </Rows>
      </Section>
    </SettingsShell>
  );
}
