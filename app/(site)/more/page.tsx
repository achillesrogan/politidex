import { MORE_LINKS } from "@/lib/device-menu.mjs";

export const metadata = { title: "More", robots: { index: false, follow: false } };

export default function MorePage() {
  return (
    <div>
      <p className="kicker">More</p>
      <h1 className="page-title">More</h1>
      <ul className="more-list">
        {MORE_LINKS.map((item) => (
          <li key={item.href}><a className="console-btn" href={item.href}>{item.label}</a></li>
        ))}
      </ul>
    </div>
  );
}
