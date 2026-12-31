/**
 * "@anna@anna.example.com" taken apart, for people who have never seen one:
 * who you are, and where your page is. No directives: used on the server
 * and in forms.
 */
export function FullUsernameParts({ username, domain }: { username: string; domain: string }) {
  return (
    <>
      A full username has two parts, like an email address: <b className="font-medium text-foreground">{username}</b> is you, and{" "}
      <b className="font-medium break-words text-foreground">{domain}</b> is where your page is.
      {domain.split(".")[0] === username.replace(/_/g, "-") && " Yours begin with the same word, so you see it twice."}
    </>
  );
}
