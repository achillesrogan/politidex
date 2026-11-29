import IndexView from "@/components/handheld/IndexView";
import { indexCards } from "@/lib/handheld.mjs";

export const metadata = { title: "People" };

export default function PeoplePage() {
  return <IndexView cards={indexCards()} />;
}
