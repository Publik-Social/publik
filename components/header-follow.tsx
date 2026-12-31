"use client";

import { useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";

/** "Follow Lea" in the header of a reading page: the way to the Follow box, gone while the box is on screen with its own button. */
export function HeaderFollow({ first }: { first: string }) {
  const [boxShows, setBoxShows] = useState(false);
  useEffect(() => {
    const box = document.getElementById("follow");
    if (!box) return;
    // not at the first glimpse of it: its heading is in view, below the header
    const watch = new IntersectionObserver(([e]) => setBoxShows(e.isIntersecting), { rootMargin: "-60px 0px -120px 0px" });
    watch.observe(box);
    return () => watch.disconnect();
  }, []);
  return (
    <a
      href="#follow"
      className={buttonVariants({ className: `max-sm:h-[34px] max-sm:px-3 max-sm:text-[14px] ${boxShows ? "invisible" : ""}` })}
    >
      Follow {first}
    </a>
  );
}
