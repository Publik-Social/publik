/** The switches and choices on Settings > Privacy and reading. Shared by the website and the app. */
import { followReplyDeps } from "@/federation";
import { setFound, setTrainingRefused } from "@/lib/found";
import { acceptAllFollowRequests, isLocked, setLocked } from "@/lib/follow-requests";
import { setReadLanguages } from "@/lib/languages";
import { setDefaultVisibility } from "@/lib/privacy";
import { sendProfileUpdate } from "@/lib/profile-update";
import { setShowSensitive } from "@/lib/sensitive";
import { canSuggest, setSuggestMe } from "@/lib/suggest";

export type PreferenceKey = "audience" | "locked" | "show_sensitive" | "read_languages" | "suggest_me" | "found_search" | "found_ai" | "found_training";

/** Save one of them, touching only the setting named. False when there is no such setting. */
export async function savePreference(key: PreferenceKey, value: unknown): Promise<boolean> {
  if (key === "audience") setDefaultVisibility(value === "public" ? "public" : "private");
  else if (key === "show_sensitive") setShowSensitive(value === true);
  else if (key === "read_languages") setReadLanguages(Array.isArray(value) ? value.map(String) : []);
  else if (key === "suggest_me" && canSuggest()) setSuggestMe(value === true);
  else if (key === "found_search") setFound({ search: value === true });
  else if (key === "found_ai") setFound({ ai: value === true });
  else if (key === "found_training") setTrainingRefused(value === true);
  else if (key === "locked") {
    const wasLocked = isLocked();
    setLocked(value === true);
    // whoever was waiting is accepted when approval is turned off
    if (wasLocked && !isLocked()) {
      try {
        await acceptAllFollowRequests(followReplyDeps());
      } catch (error) {
        console.error("[privacy] accepting waiting follow requests failed:", error);
      }
    }
    await sendProfileUpdate();
  } else return false;
  return true;
}
