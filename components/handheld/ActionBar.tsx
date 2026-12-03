import Link from "next/link";
import { LEGAL_LINKS, MENU_LINKS } from "@/lib/device-menu.mjs";

export default function ActionBar({ backHref }: { backHref: string }) {
  return (
    <>
      <nav id="site-menu" className="site-menu" aria-label="Sections">
        {MENU_LINKS.map((item) => (
          <Link key={item.href} className="console-btn" href={item.href}>{item.label}</Link>
        ))}
      </nav>
      <nav className="action-bar" aria-label="Page">
        <a className="console-btn" href={backHref}>Back</a>
        <Link className="console-btn" href="/">Home</Link>
        <a className="console-btn" href="#main">Scan</a>
        <a className="console-btn" href="#site-menu">Menu</a>
      </nav>
    </>
  );
}

export function LegalRow() {
  return (
    <nav className="legal-row" aria-label="About and policies">
      {LEGAL_LINKS.map((item) => (
        <Link key={item.href} className="console-btn" href={item.href}>{item.label}</Link>
      ))}
    </nav>
  );
}
