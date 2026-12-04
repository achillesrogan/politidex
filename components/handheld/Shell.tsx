import Link from "next/link";
import DisplayPrefs from "@/components/DisplayPrefs";
import { CONTACTS } from "@/lib/handheld.mjs";

export default function Shell({ page, preface, children }: { page: "index" | "entry"; preface?: React.ReactNode; children: React.ReactNode }) {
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
          <div className="device-foot">
            <span className="grille" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</span>
            <span>Editorial: <a href={"mailto:" + CONTACTS.editor}>{CONTACTS.editor}</a> · Corrections: <a href={"mailto:" + CONTACTS.corrections}>{CONTACTS.corrections}</a> · <Link href="/corrections">Corrections log</Link></span>
            <DisplayPrefs />
          </div>
        </div>
      </div>
    </div>
  );
}

export function Controls({ hint, backHref, aLabel, aDisabled }: { hint: string; backHref: string; aLabel: string; aDisabled?: boolean }) {
  return (
    <>
      <div className="dpad">
        <button type="button" className="dpad-btn dpad-up" data-act="tab-prev" aria-label="Up" aria-keyshortcuts="ArrowUp">▲</button>
        <button type="button" className="dpad-btn dpad-left" data-act="prev" aria-label="Previous" aria-keyshortcuts="ArrowLeft">◀</button>
        <button type="button" className="dpad-btn dpad-right" data-act="next" aria-label="Next" aria-keyshortcuts="ArrowRight">▶</button>
        <button type="button" className="dpad-btn dpad-down" data-act="tab-next" aria-label="Down" aria-keyshortcuts="ArrowDown">▼</button>
        <span className="dpad-center" aria-hidden="true" />
      </div>
      <div className="ab">
        <Link className="ab-btn ab-b" href={backHref}><span>B</span>Back</Link>
        <button type="button" className="ab-btn ab-a" data-act="open" disabled={aDisabled} title={aDisabled ? "Compare is not part of this version" : undefined}><span>A</span>{aLabel}</button>
      </div>
      <p className="control-hint">{hint}</p>
    </>
  );
}

export function ControlsBar(props: { hint: string; backHref: string; aLabel: string; aDisabled?: boolean }) {
  return (
    <div className="controls-bottom" role="group" aria-label="Device controls">
      <Controls {...props} />
    </div>
  );
}
