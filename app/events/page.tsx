import { redirect } from "next/navigation";

/** Events live on her page, under their own tab. */
export default function EventsPage() {
  redirect("/?kind=events");
}
