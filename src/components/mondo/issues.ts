/** MONDO mode issues, in the order the globe cycles through them. */

export type Issue = {
  id: string;
  name: string;
};

export const ISSUES: readonly Issue[] = [
  { id: "cyberspace", name: "Cyberspace" },
];

export const MASTHEADS: Readonly<Record<string, string>> = {
  "/": "Erik’s Webpage",
  "/work": "Work",
  "/projects": "Projects",
  "/talks": "Talks",
  "/guestbook": "Guestbook",
};

/** Only reachable from the MONDO marquee, and only ever shown in MONDO. */
export const GUESTBOOK_PATH = "/guestbook";
