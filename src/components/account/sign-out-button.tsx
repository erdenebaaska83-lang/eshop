"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/client";

export function SignOutButton() {
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="outline"
      className="rounded-full"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await signOut();
      }}
    >
      {pending ? "Гарч байна…" : "Гарах"}
    </Button>
  );
}
