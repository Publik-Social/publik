import { redirect } from "next/navigation";

/** Where letters of picked links were written for one afternoon. They are drafts among her essays now (lib/picks). */
export default function LetterPage() {
  redirect("/manage/essays");
}
