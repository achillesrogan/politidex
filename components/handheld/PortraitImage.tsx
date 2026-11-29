"use client";

import { useState } from "react";

export default function PortraitImage({
  src,
  name,
  attribution,
  initials,
  backdrop,
  credit,
  fallbackCaption,
  failedCaption = "Portrait failed to load",
}: {
  src: string | null;
  name: string;
  attribution?: string | null;
  initials: string;
  backdrop: string;
  credit?: React.ReactNode;
  fallbackCaption?: React.ReactNode;
  failedCaption?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const show = Boolean(src) && !failed;
  const alt = attribution ? name + ". " + attribution : name;
  const caption = show ? credit : (failed ? failedCaption : fallbackCaption);
  return (
    <>
      <div className="plate">
        <div className="plate-bg" style={{ background: backdrop }} />
        {show ? (
          <img src={src || undefined} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
        ) : (
          <div className="plate-ph">{initials}</div>
        )}
        <div className="scan-beam" aria-hidden="true" />
      </div>
      {caption ? <p className="caption">{caption}</p> : null}
    </>
  );
}
