import { redirect } from "next/navigation";

/** Who she follows is the first tab of People; this older address lands there. */
export default function FollowingPage() {
  redirect("/people");
}
