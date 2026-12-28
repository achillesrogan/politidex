/** One-sentence plain-English restatements of official roll-call questions and measures. */

const BANNED = /\b(sponsors?|owns|bought|score|rank|grade|leaderboard|xp|battle|verdict)\b/i;
const MAX_LEN = 240;

const BILL = /\b(H\.?\s*R\.?|S\.?|H\.?\s*J\.?\s*RES\.?|S\.?\s*J\.?\s*RES\.?|H\.?\s*CON\.?\s*RES\.?|S\.?\s*CON\.?\s*RES\.?|H\.?\s*RES\.?|S\.?\s*RES\.?|PN)\s*\.?\s*(\d+(?:-\d+)?)/i;

const KIND_LABEL = {
  HR: "H.R.",
  S: "S.",
  HJRES: "H.J.Res.",
  SJRES: "S.J.Res.",
  HCONRES: "H.Con.Res.",
  SCONRES: "S.Con.Res.",
  HRES: "H.Res.",
  SRES: "S.Res.",
  PN: "PN",
};

function clean(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function kindKey(raw) {
  const key = String(raw || "").replace(/[^A-Za-z]/g, "").toUpperCase();
  if (key === "HR" || key === "HR.") return "HR";
  if (key === "S") return "S";
  if (key === "HJRES") return "HJRES";
  if (key === "SJRES") return "SJRES";
  if (key === "HCONRES") return "HCONRES";
  if (key === "SCONRES") return "SCONRES";
  if (key === "HRES") return "HRES";
  if (key === "SRES") return "SRES";
  if (key === "PN") return "PN";
  return null;
}

export function parseMeasure(legis) {
  const text = clean(legis);
  if (!text) return null;
  const match = text.match(BILL);
  if (!match) {
    if (/^S\.?\s*Amdt\.?/i.test(text) || /^H\.?\s*Amdt\.?/i.test(text)) {
      return { kind: "AMDT", number: "", label: text.replace(/\s+/g, " ") };
    }
    return { kind: "OTHER", number: "", label: text };
  }
  const kind = kindKey(match[1]);
  if (!kind) return { kind: "OTHER", number: match[2], label: text };
  const label = kind === "PN" ? "PN " + match[2] : KIND_LABEL[kind] + " " + match[2];
  return { kind, number: match[2], label };
}

export function formatLegis(legis) {
  const parsed = parseMeasure(legis);
  return parsed ? parsed.label : clean(legis);
}

function stripHtml(value) {
  return clean(String(value || "").replace(/<[^>]+>/g, " "));
}

function firstSentence(text) {
  const value = stripHtml(text).replace(/\s+/g, " ").trim();
  if (!value) return "";
  const match = value.match(/^(.+?[.!?])(?:\s|$)/);
  return clean(match ? match[1] : value).replace(/[.!?]+$/, "");
}

function crsSentence(vote) {
  const raw = vote.crs_summary || vote.congress_summary || vote.bill_summary || vote.summary || "";
  const text = stripHtml(raw);
  if (!text) return "";
  const billLead = text.match(/\bThis (?:bill|resolution|joint resolution|concurrent resolution)\b[^.!?]*[.!?]/i);
  if (billLead) return firstSentence(billLead[0]);
  const sentences = text.split(/(?<=[.!?])\s+/).map((part) => firstSentence(part)).filter(Boolean);
  if (sentences.length >= 2 && /^(?:[A-Z0-9].{0,80})$/.test(sentences[0]) && sentences[0].split(" ").length <= 12) {
    return sentences[1];
  }
  return sentences[0] || "";
}

function stripConfirmationPrefix(text) {
  return clean(text).replace(/^confirmation:\s*/i, "");
}

function looksProceduralTitle(text, question) {
  const value = clean(text);
  if (!value) return true;
  if (/^no short title on file\.?$/i.test(value)) return true;
  if (question && value.toLowerCase() === clean(question).toLowerCase()) return true;
  return /^(upon |on cloture|on the motion|motion to invoke|cloture on)/i.test(value)
    || /\b(cloture|motion to proceed|roll[- ]call)\b/i.test(value)
    || /\bAmdt\.\s*No\.\s*\d+/i.test(value);
}

function officialSubject(vote, extras) {
  const crs = crsSentence(vote) || crsSentence(extras || {});
  if (crs) return { text: crs, source: "crs" };
  const title = stripConfirmationPrefix(vote.short_title || vote.document_short_title || extras?.short_title || extras?.title || vote.title);
  if (title && !sameMeasure(title, vote.legis) && !looksProceduralTitle(title, vote.question)) return { text: title, source: "title" };
  const documentText = stripConfirmationPrefix(vote.document_title || vote.vote_document_text || vote.amendment_purpose);
  if (documentText && !sameMeasure(documentText, vote.legis) && !looksProceduralTitle(documentText, vote.question)) {
    return { text: documentText, source: "desc" };
  }
  const desc = stripConfirmationPrefix(vote.desc);
  if (desc && !sameMeasure(desc, vote.legis) && !looksProceduralTitle(desc, vote.question)) {
    return { text: desc, source: "desc" };
  }
  const voteTitle = stripConfirmationPrefix(vote.vote_title);
  if (voteTitle && !looksProceduralTitle(voteTitle, vote.question)) {
    return { text: voteTitle, source: "desc" };
  }
  return { text: "", source: "" };
}

function sameMeasure(text, legis) {
  const left = formatLegis(text).toLowerCase();
  const right = formatLegis(legis).toLowerCase();
  return Boolean(left && right && left === right);
}

function trimBoilerplate(text) {
  return clean(text)
    .replace(/,?\s+and for other purposes\.?$/i, "")
    .replace(/[.]+$/, "");
}

function lowerLead(text) {
  const value = clean(text);
  if (!value) return "";
  if (/^(H\.R\.|S\.|H\.J\.Res\.|S\.J\.Res\.|H\.Con\.Res\.|S\.Con\.Res\.|H\.Res\.|S\.Res\.|PN\b)/.test(value)) return value;
  return value.charAt(0).toLowerCase() + value.slice(1);
}

function integrateSubject(subject) {
  const text = trimBoilerplate(subject);
  if (!text) return "";
  if (/^to\s+/i.test(text)) return "a bill " + lowerLead(text);
  if (/^(a|an)\s+(bill|resolution|joint resolution|concurrent resolution|original bill)\b/i.test(text)) return lowerLead(text);
  if (/^providing for consideration\b/i.test(text)) return lowerLead(text);
  if (/^(recognizing|expressing|honoring|commending|congratulating|supporting)\b/i.test(text)) return lowerLead(text);
  return text;
}

function nominationPhrase(vote, extras) {
  const label = formatLegis(vote.legis) || "the nomination";
  const subject = officialSubject(vote, extras);
  const text = trimBoilerplate(stripConfirmationPrefix(subject.text));
  if (text && /to be\b/i.test(text)) return text;
  if (text && !sameMeasure(text, vote.legis)) return label + " (" + text + ")";
  return label;
}

function isBareAmendment(legis) {
  return /^(?:S|H)\.?\s*Amdt\.?$/i.test(clean(legis));
}

function amendmentFromQuestion(question) {
  const text = clean(question);
  const full = text.match(/\b((?:S|H)\.Amdt\.\s*\d+(?:\s+to\s+(?:(?:S|H)\.Amdt\.\s*\d+|H\.R\.\s*\d+|S\.\s*\d+|H\.Con\.Res\.\s*\d+|S\.Con\.Res\.\s*\d+|H\.J\.Res\.\s*\d+|S\.J\.Res\.\s*\d+|H\.Res\.\s*\d+|S\.Res\.\s*\d+))*)/i);
  if (full) return full[1].replace(/\s+/g, " ");
  const numbered = text.match(/\bAmdt\.\s*No\.\s*(\d+)/i);
  if (numbered) return "S.Amdt. " + numbered[1];
  return "";
}

function isAmendmentIdentifier(text) {
  return /^(?:S|H)\.Amdt\.\s*\d+/i.test(clean(text));
}

function withPurpose(target, vote, extras) {
  const subject = officialSubject(vote, extras);
  const purpose = trimBoilerplate(subject.text);
  if (purpose && !/^to\s+/i.test(purpose) && !purpose.toLowerCase().includes(String(target).toLowerCase())) {
    return target + ", " + integrateSubject(purpose);
  }
  if (purpose && /^to\s+/i.test(purpose)) return target + ", " + lowerLead(purpose);
  return target;
}

function amendmentPhrase(vote, extras) {
  const extracted = amendmentFromQuestion(vote.question);
  const label = extracted || (isBareAmendment(vote.legis) ? "" : formatLegis(vote.legis));
  const target = label || "the amendment named in the official roll call";
  return withPurpose(target, vote, extras);
}

function amendmentVoteTarget(vote, extras) {
  const extracted = amendmentFromQuestion(vote.question);
  if (extracted || isBareAmendment(vote.legis) || isAmendmentIdentifier(vote.legis)) {
    return amendmentPhrase(vote, extras);
  }
  return "the amendment to " + measurePhrase(vote, extras);
}

function isSpecialRule(vote, extras) {
  const blob = [officialSubject(vote, extras).text, vote.desc, vote.title, vote.question].map(clean).join(" ");
  return /providing for consideration|relating to consideration/i.test(blob);
}

function measurePhrase(vote, extras) {
  if (isBareAmendment(vote.legis) || amendmentFromQuestion(vote.question)) {
    return amendmentPhrase(vote, extras);
  }
  const label = formatLegis(vote.legis);
  const subject = officialSubject(vote, extras);
  const integrated = integrateSubject(subject.text);
  if (label && integrated) {
    if (integrated.toLowerCase().includes(label.toLowerCase())) return integrated;
    if (/^(a|an)\s+/i.test(integrated) || /^(providing|recognizing|expressing|honoring|commending|congratulating|supporting)\b/i.test(integrated)) {
      return label + ", " + integrated;
    }
    if (subject.source === "crs") return label + ", which " + integrated.replace(/^This (bill|resolution|joint resolution|concurrent resolution)\s+/i, "");
    return label + ", the " + integrated.replace(/^the\s+/i, "");
  }
  if (label) return label;
  if (integrated) return integrated;
  return "the measure named in the official roll call";
}

function questionKey(question) {
  return clean(question).toLowerCase();
}

function classify(question, legis) {
  const q = questionKey(question);
  const measure = parseMeasure(legis);
  if (/veto|objections of the president/.test(q)) return "veto";
  if (/suspend the rules and concur/.test(q)) return "suspend-concur";
  if (/suspend the rules and agree/.test(q)) return "suspend-agree";
  if (/suspend the rules and pass/.test(q)) return "suspend-pass";
  if (/cloture/.test(q) && /motion to proceed/.test(q)) return "cloture-proceed";
  if (/cloture/.test(q)) return "cloture";
  if (/motion to proceed/.test(q)) return "proceed";
  if (/motion to discharge|discharge/.test(q) && /motion/.test(q)) return "discharge";
  if (/motion to table|on the table/.test(q)) return "table";
  if (/recommit|motion to commit/.test(q)) return "recommit";
  if (/previous question/.test(q)) return "previous";
  if (/conference report/.test(q)) return "conference";
  if (/\bconcurrent\s+resolution\b/.test(q) && !/motion to proceed|cloture/.test(q)) return "concurrent";
  if (/\bconcur\b/.test(q)) return "concur";
  if (/nomination/.test(q) || (measure && measure.kind === "PN")) return "nomination";
  if (/waive.*budget|budgetary discipline|budget act waiver/.test(q)) return "budget-waiver";
  if (/agreeing to the amendment|on the amendment|amendment/.test(q)) return "amendment";
  if (/\bconcurrent\s+resolution\b/.test(q) || ((measure && (measure.kind === "HCONRES" || measure.kind === "SCONRES")) && /resolution|agreeing/.test(q))) return "concurrent";
  if (/agreeing to the resolution|on the resolution/.test(q)) return "resolution";
  if (/^passage\b|on passage|passage of the bill|on the joint resolution|on the bill/.test(q)) return "passage";
  if (/quorum/.test(q)) return "quorum";
  return "generic";
}

function sentenceFor(kind, vote, extras) {
  const measure = measurePhrase(vote, extras);
  const nomination = nominationPhrase(vote, extras);
  const question = clean(vote.question);
  switch (kind) {
    case "passage":
      return "Final vote on whether to pass " + measure;
    case "suspend-pass":
      if (/as amended/i.test(question)) {
        return "Fast-track vote under suspension of the rules (two-thirds majority required) to pass the amended bill " + measure;
      }
      return "Fast-track vote (requiring a two-thirds majority) to pass " + measure + ", without floor amendments";
    case "suspend-concur":
      return "Fast-track vote (requiring a two-thirds majority) on whether to concur in the Senate amendment to " + measure;
    case "suspend-agree":
      return "Fast-track vote (requiring a two-thirds majority) on whether to agree to " + measure;
    case "table":
      return "Procedural vote to set aside and end consideration of " + measure;
    case "recommit":
      return "Procedural vote to send " + measure + " back to committee rather than voting on final passage";
    case "cloture":
      return "Procedural Senate vote to end debate and move toward a final vote on " + (classify(vote.question, vote.legis) === "nomination" || /nomination|\bPN\b/i.test(question + " " + (vote.legis || "")) ? nomination : measure);
    case "cloture-proceed":
      return "Procedural Senate vote to end debate on whether to take up " + measure;
    case "previous":
      if (isSpecialRule(vote, extras)) {
        return "Procedural House vote to end debate on the rule governing floor consideration of " + measure;
      }
      return "Procedural vote to end debate and move directly to a final vote on " + (formatLegis(vote.legis) || measure);
    case "resolution": {
      const subject = officialSubject(vote, extras).text;
      if (isSpecialRule(vote, extras)) {
        const underlying = subject.match(/\b(?:H\.?\s*R\.?|S\.?|H\.?\s*J\.?\s*Res\.?|S\.?\s*J\.?\s*Res\.?)\s*\.?\s*\d+/i);
        if (underlying) return "Vote to set the floor debate and amendment rules for " + formatLegis(underlying[0]);
        return "Vote to set the floor debate and amendment rules in " + measure;
      }
      if (/^H\.Res\./i.test(formatLegis(vote.legis))) {
        return "Vote on whether to adopt House resolution " + measure;
      }
      return "Vote on whether to adopt " + measure;
    }
    case "concurrent":
      return "Vote on whether to adopt concurrent resolution " + measure;
    case "amendment":
      return "Vote on whether to agree to " + amendmentVoteTarget(vote, extras);
    case "budget-waiver":
      return "Procedural Senate vote on whether to waive budget rules for " + amendmentPhrase(vote, extras);
    case "concur":
      return "Vote on whether to concur in the amendment to " + measure;
    case "conference":
      return "Vote on whether to agree to the conference report on " + measure;
    case "nomination":
      return "Vote on whether to confirm " + nomination;
    case "veto":
      return "Vote on whether to override the presidential veto of " + measure;
    case "proceed":
      return "Procedural Senate vote on whether to take up " + measure;
    case "discharge":
      return "Procedural vote to discharge a committee from further consideration of " + measure;
    case "quorum":
      return "Procedural quorum call recorded by the chamber clerk";
    default:
      if (question && (vote.legis || officialSubject(vote, extras).text)) {
        return "Recorded vote on " + question.replace(/^On\s+/i, "").replace(/\.$/, "") + " concerning " + measure;
      }
      if (question) return "Recorded vote on " + question.replace(/^On\s+/i, "");
      return "Recorded vote on " + measure;
  }
}

function trimDanglingConnector(text) {
  return clean(text).replace(/\s+(?:relating to|to|for|of|on|in|with|and|or)$/i, "");
}

function dropUnclosedQuote(text) {
  let value = String(text || "");
  const straight = (value.match(/"/g) || []).length;
  if (straight % 2 === 1) value = trimDanglingConnector(value.slice(0, value.lastIndexOf('"')).replace(/[,\s]+$/, ""));
  const curlyOpen = (value.match(/“/g) || []).length;
  const curlyClose = (value.match(/”/g) || []).length;
  if (curlyOpen > curlyClose) value = trimDanglingConnector(value.slice(0, value.lastIndexOf("“")).replace(/[,\s]+$/, ""));
  return value;
}

function capSentence(text) {
  let value = clean(text).replace(/[.]+$/, "");
  if (value.length > MAX_LEN - 1) {
    const sliced = value.slice(0, MAX_LEN - 1);
    const cut = Math.max(sliced.lastIndexOf(","), sliced.lastIndexOf(" "));
    value = dropUnclosedQuote((cut > 40 ? sliced.slice(0, cut) : sliced).replace(/[.,;:]+$/, ""));
  } else {
    value = dropUnclosedQuote(value);
  }
  if (!value) return "";
  value = value.charAt(0).toUpperCase() + value.slice(1);
  return value + ".";
}

export function voteSummaryCopyIsClean(text) {
  return !BANNED.test(String(text || ""));
}

export function isOneSentence(text) {
  const value = clean(text);
  if (!value.endsWith(".")) return false;
  const body = value.slice(0, -1)
    .replace(/\b(?:H\.R|H\.J\.Res|S\.J\.Res|H\.Con\.Res|S\.Con\.Res|H\.Res|S\.Res|S\.Amdt|H\.Amdt|U\.S|Mr|Mrs|Ms|Dr|Jr|Sr|No|Amdt)\./gi, "abbr")
    .replace(/\bS\./g, "abbr")
    .replace(/\b[A-Z]\./g, "abbr")
    .replace(/\bFY\d{4}\b/g, "fy");
  return Boolean(body) && !/[.!?]\s/.test(body) && !/[.!?]$/.test(body);
}

export function billIndexFromProfile(profile) {
  const index = new Map();
  const rows = []
    .concat((profile && profile.bills) || [])
    .concat((((profile && profile.cosponsors) || []).flatMap((row) => row.examples || [])));
  for (const row of rows) {
    const parsed = parseMeasure(row && (row.label || row.legis || ((row.type || "") + " " + (row.number || ""))));
    if (!parsed || !parsed.number) continue;
    const title = clean(row.title || row.short_title);
    if (!title) continue;
    index.set(parsed.kind + ":" + parsed.number, {
      title,
      short_title: clean(row.short_title) || title,
      summary: row.summary || row.crs_summary || row.bill_summary || "",
    });
  }
  return index;
}

export function extrasForVote(vote, index) {
  const parsed = parseMeasure(vote && vote.legis);
  if (!parsed || !index || !index.get) return {};
  return index.get(parsed.kind + ":" + parsed.number) || {};
}

export function votePlainSummary(vote, extras) {
  if (!vote || typeof vote !== "object") return null;
  const question = clean(vote.question);
  const legis = clean(vote.legis);
  const desc = clean(vote.desc);
  if (!question && !legis && !desc && !crsSentence(vote) && !clean(vote.title)) return null;
  const kind = classify(question, legis);
  const sentence = capSentence(sentenceFor(kind, vote, extras || {}));
  return sentence || null;
}
