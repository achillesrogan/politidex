import Link from "next/link";
import DisplayPrefs from "@/components/DisplayPrefs";
import { CONTACTS } from "@/lib/handheld.mjs";
import ActionBar, { LegalRow } from "./ActionBar";

export default function Shell({ page, preface, children }: { page: "index" | "entry"; preface?: React.ReactNode; children: React.ReactNode }) {
  const backHref = page === "entry" ? "/people" : "/";
  return (
    <div className="field-app" data-page={page}>
      <a className="skip" href="#main">Skip to content</a>
      <div className="stage">
        <div className="device">
          <div className="device-top">
            <div className="leds" aria-hidden="true"><span className="led led-power" /><span className="led led-sync" /></div>
            <Link className="brand" href="/people">Politidex<span>Record reader</span></Link>
            <div className="seen-meter" id="seen-meter" aria-live="polite" title="Viewed on this device only. Not a score.">
              Seen —
              <span className="hint">This device only, not a score</span>
            </div>
          </div>
          {preface ? <div className="record-preface">{preface}</div> : null}
          {children}
          <ActionBar backHref={backHref} />
          <div className="device-foot">
            <span className="grille" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</span>
<span>Editorial: <a href={"mailto:" + CONTACTS.editor}>{CONTACTS.editor}</a> · Corrections: <a href={"mailto:" + CONTACTS.corrections}>{CONTACTS.corrections}</a> · <Link href="/corrections">Corrections log</Link></span>
            <LegalRow />
            <DisplayPrefs />
          </div>
        </div>
      </div>
    </div>
  );
}
