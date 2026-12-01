export const FEED_DEEP_MARKERS: string[];
export function headlinesFeed(input: { siteUrl: string; items?: { title?: string; link?: string }[] }): string;
export function feedHasDeepMarker(xml: string): boolean;
