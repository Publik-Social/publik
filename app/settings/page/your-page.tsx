import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { ownAddress, ownLinkState } from "@/lib/verified-links";
import { PageForm } from "./page-form";

/** The form with what's saved now. A save gives it new values, and it starts over from them. */
export function YourPage() {
  const { name, tagline, bio, avatarUrl, headerUrl, fields } = getProfile();
  const saved = { name, tagline, bio, avatarUrl, headerUrl, fields: fields.map((f) => ({ name: f.name, value: f.value })) };
  return <PageForm key={JSON.stringify(saved)} saved={saved} handle={config.displayHandle} address={ownAddress()} linkStates={saved.fields.map((f) => ownLinkState(f.value))} />;
}
