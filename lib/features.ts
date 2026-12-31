/**
 * The features she can turn on and off (Settings > Features). The rule,
 * everywhere: Settings turns it on, Manage is where it's run, her page is
 * where people see it. Off means it leaves her page and nothing new starts.
 * What people already have keeps working, and nothing is deleted.
 */
import { emailConnected, emailOn } from "@/lib/email/config";
import { hasEvents, listEvents } from "@/lib/events/events";
import { countReaders } from "@/lib/email/readers";
import { groupsOn, listGroups } from "@/lib/groups";
import { plausibleAccount, plausibleOn } from "@/lib/plausible";
import { getShow, keptReplies, podcastOn } from "@/lib/podcast";
import { supportMode, supportSettings, supportOffered } from "@/lib/support/config";
import { countActive, listSupporters } from "@/lib/support/supporters";
import { countGroupsWaiting } from "@/lib/waiting";

/** `none`: not set up yet */
export type FeatureState = "none" | "on" | "off";
export type Feature = "podcast" | "groups" | "email" | "support" | "plausible";

/** the ones run in Manage; visitor numbers are read in Plausible. Events need no turning on: they are there once she makes one */
export type Managed = Exclude<Feature, "plausible"> | "events";

export function featureStates(): Record<Feature, FeatureState> {
  const support = supportSettings();
  return {
    podcast: !getShow() ? "none" : podcastOn() ? "on" : "off",
    groups: listGroups().length === 0 ? "none" : groupsOn() ? "on" : "off",
    email: !emailConnected() ? "none" : emailOn() ? "on" : "off",
    support: !supportMode() || !support.seller ? "none" : support.on ? "on" : "off",
    plausible: !plausibleAccount() ? "none" : plausibleOn() ? "on" : "off",
  };
}

const n = (count: number, one: string, many: string) => `${count.toLocaleString("en-GB")} ${count === 1 ? one : many}`;

/** What Manage lists: the features there is something to run in, each with how it's going. */
export function managed(): { key: Managed; line: string; count: number }[] {
  const states = featureStates();
  const out: { key: Managed; line: string; count: number }[] = [];
  const off = (key: Feature, line: string) => (states[key] === "off" ? "Off" : line);

  const show = getShow();
  if (show) {
    const kept = keptReplies().length;
    out.push({ key: "podcast", line: off("podcast", kept ? `${show.title}, ${n(kept, "reply", "replies")} to answer` : show.title), count: kept });
  }
  if (hasEvents()) {
    const { coming } = listEvents();
    out.push({ key: "events", line: coming.length ? coming.map((e) => e.title).join(", ") : "Nothing planned", count: 0 });
  }
  const groups = listGroups();
  if (groups.length > 0) {
    const waiting = countGroupsWaiting();
    const names = groups.map((g) => g.name).join(", ");
    out.push({ key: "groups", line: off("groups", waiting ? `${names}, ${waiting} waiting for you` : names), count: waiting });
  }
  const readers = countReaders().confirmed;
  if (states.email === "on" || (states.email === "off" && readers > 0)) {
    out.push({ key: "email", line: off("email", n(readers, "reader", "readers")), count: 0 });
  }
  const mode = supportMode();
  const known = listSupporters().length > 0;
  if (known || (mode && supportOffered())) {
    const active = countActive();
    // people go on paying while support is closed to new ones
    out.push({ key: "support", line: active ? n(active, "supporter", "supporters") : known && !mode ? "From Substack" : states.support === "on" ? "No supporters yet" : states.support === "off" ? "Off" : "Not finished", count: 0 });
  }
  return out;
}
