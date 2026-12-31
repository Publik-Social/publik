import { redirect } from "next/navigation";
import { EventForm } from "@/components/events/event-form";
import { unreadActivityCounts } from "@/lib/activity";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";

export const metadata = { title: "New event" };

export default async function NewEventPage() {
  if (!(await isAuthed())) redirect("/login?next=/events/new");
  return (
    <main className="min-h-screen pb-20">
      <EventForm head={{ handle: config.displayHandle, me: getProfile(), unread: unreadCount(), activity: unreadActivityCounts().total, back: "/" }} />
    </main>
  );
}
