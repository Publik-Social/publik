import { Card, CardContent } from "@/components/ui/card";
import { AppHeader } from "@/components/app-header";
import ComposeForm from "./compose-form";
import { config } from "@/lib/config";
import { isAuthed } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function ComposePage() {
  if (!(await isAuthed())) redirect("/login");
  return (
    <main className="lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      <AppHeader handle={config.displayHandle} />
      <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-5 py-6">
          <h1 className="text-lg font-semibold">New post</h1>
          <Card>
            <CardContent className="py-6">
              <ComposeForm />
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
