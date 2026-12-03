import Link from "next/link";
import Footer from "@/components/Footer";
import PageTrust from "@/components/PageTrust";
import DisplayPrefs from "@/components/DisplayPrefs";
import { NAV, SITE } from "@/lib/site";
import "../app/handheld.css";

export default function SiteFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="field-app" data-page="doc">
      <a className="skip" href="#main">Skip to content</a>
      <div className="banner">
        <strong>In development.</strong> Politidex is an early, unlaunched build. Coverage is incomplete, and every fact shown links to its public source.
      </div>
      <div className="stage">
        <div className="device">
          <div className="device-top">
            <div className="leds" aria-hidden="true"><span className="led led-power" /><span className="led led-sync" /></div>
            <Link className="brand" href="/">Politidex<span>Record reader</span></Link>
          </div>
          <nav className="doc-nav" aria-label="Main">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href}>{item.label}</Link>
            ))}
          </nav>
          <div className="screens-plain">
            <div className="lcd lcd-doc" id="main" tabIndex={-1}>
              <PageTrust />
              {children}
              <Footer />
            </div>
          </div>
          <div className="device-foot">
            <span className="grille" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</span>
            <span>Editorial: <a href={"mailto:" + SITE.editorEmail}>{SITE.editorEmail}</a> · Corrections: <a href={"mailto:" + SITE.correctionsEmail}>{SITE.correctionsEmail}</a></span>
            <DisplayPrefs />
          </div>
        </div>
      </div>
    </div>
  );
}
