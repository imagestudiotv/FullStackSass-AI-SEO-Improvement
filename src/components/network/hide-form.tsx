"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { hideByTokenAction } from "@/lib/club/actions";

import { Icon } from "./icon";

/** The hide page's button (app/(marketing)/network/hide/[token]). */
export function HideProfileForm({
  token,
  body,
  alreadyHidden,
  copy,
}: {
  token: string;
  body: string;
  alreadyHidden: boolean;
  copy: { button: string; doneTitle: string; doneBody: string; dashboard: string; invalid: string };
}) {
  const [state, setState] = useState<"idle" | "done" | "invalid">(alreadyHidden ? "done" : "idle");
  const [pending, start] = useTransition();
  if (state === "done") {
    return (
      <>
        <p className="strong">
          <Icon name="checkcircle" /> {copy.doneTitle}
        </p>
        <p className="sub">{copy.doneBody}</p>
        <Link className="btn" href="/network/profile">
          {copy.dashboard}
        </Link>
      </>
    );
  }
  if (state === "invalid") return <p className="sub">{copy.invalid}</p>;
  return (
    <>
      <p className="sub">{body}</p>
      <div>
        <button
          type="button"
          className="btn primary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const result = await hideByTokenAction(token);
              setState(result.ok ? "done" : "invalid");
            })
          }
        >
          <Icon name="hide" /> {copy.button}
        </button>
      </div>
    </>
  );
}
