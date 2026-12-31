import Link from "next/link";
import { Message } from "@/components/setting-parts";

/** On a Manage page whose feature is off: what that means, and where the switch is. */
export function OffNote({ children }: { children: string }) {
  return (
    <Message>
      {children}{" "}
      <Link href="/settings/features" className="font-medium underline underline-offset-4">
        Turn it on in Settings
      </Link>
    </Message>
  );
}
