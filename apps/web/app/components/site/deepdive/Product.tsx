import { container, SectionHeading } from "../ui";
import { DeepDive } from "./DeepDive";

export function Product() {
  return (
    <section className={container}>
      <SectionHeading
        title="Every way to finish a book."
        sub="All in one place."
        lead="Read a chapter on the train, listen to the next one on the walk home, and pick up the page where the voice stopped."
      />
      <DeepDive />
    </section>
  );
}
