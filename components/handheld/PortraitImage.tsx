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
}: {
  src: string | null;
  name: string;
  attribution?: string | null;
  initials: string;
  backdrop: string;
  credit?: React.ReactNode;
  fallbackCaption?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const show = Boolean(src) && !failed;
  const alt = attribution ? name + ". " + attribution : name;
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
      {credit || fallbackCaption ? <p className="caption">{show ? credit : fallbackCaption}</p> : null}
    </>
  );
}
