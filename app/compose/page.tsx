import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import ComposeForm from "./compose-form";
export default function ComposePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 px-5 pt-14 pb-24">
      <header className="flex items-end justify-between">
        <h1 className="font-serif text-2xl font-semibold tracking-tight">New post</h1>
        <Button asChild variant="ghost">
          <Link href="/">Archive</Link>
        </Button>
      </header>
      <Card>
        <CardHeader className="hidden">
          <CardTitle>Unified composer</CardTitle>
        </CardHeader>
        <CardContent>
          <ComposeForm />
        </CardContent>
      </Card>
    </main>
  );
}
