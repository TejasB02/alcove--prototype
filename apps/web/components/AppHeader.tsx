import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { Logo } from "./Logo";

const steps = [
  { href: "/", name: "Your home" },
  { href: "/room", name: "Furnish" },
];

/** The same on every page, so the way back and the way on are always in the same place. */
export function AppHeader({ step, children }: { step: 0 | 1; children?: ReactNode }) {
  return (
    <header className="bar">
      <Link className="bar-logo" href="/" aria-label="Alcove+, start"><Logo /></Link>
      <nav aria-label="Steps">
        <ol className="steps">
          {steps.map(({ href, name }, i) => (
            <li key={href}>
              <Link href={href} aria-current={i === step ? "step" : undefined}>
                {i < step && <Icon name="back" size={16} />}
                {i === step && <span className="step-number">{i + 1}</span>}
                {name}
                {i > step && <Icon name="next" size={16} />}
              </Link>
            </li>
          ))}
        </ol>
      </nav>
      <div className="bar-actions">{children}</div>
    </header>
  );
}
