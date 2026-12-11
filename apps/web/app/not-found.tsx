import type { Metadata } from "next";
import { StatusPage } from "./components/status/StatusPage";
import { ButtonLink } from "./components/site/ui";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <StatusPage word="404" title="This page isn’t on the shelf." sub="It may have moved, or never existed.">
      <div className="flex flex-wrap gap-3">
        <ButtonLink href="/" variant="primary">
          Back to home
        </ButtonLink>
        <ButtonLink href="/#faq" variant="secondary">
          Read the FAQ
        </ButtonLink>
      </div>
    </StatusPage>
  );
}
