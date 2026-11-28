/** Canonical page from dmytro-afonin/labdm-donate (`site.url` and the donate.labdm.dev domain). */
export const DONATE_URL = "https://donate.labdm.dev";

export const CHANGELOG: ReadonlyArray<{ version: string; date: string; items: readonly string[] }> = [
  {
    version: "Unreleased",
    date: "2026-11-28",
    items: [
      "Shell chrome matches the paper canvas and the bottom navigation fits the phone viewport.",
      "Sent group invites no longer appear as invitations you can accept yourself.",
      "Progression milestone knobs are exactly two concentric circles.",
      "About reports the deployed release and checks the server build instead of only the service worker.",
    ],
  },
  {
    version: "0.1.10",
    date: "2026-11-28",
    items: [
      "Polished the progress meter, done stamp and shell backgrounds.",
      "Delivered group invitations by email, in-app message and push.",
    ],
  },
  {
    version: "0.1.9",
    date: "2026-11-28",
    items: [
      "Scoped repeating tasks to their own tab and added reset settings.",
      "Rebuilt Groups and scoped invites.",
      "Fixed Groups refresh, invite visibility, group management and the Manage tab.",
    ],
  },
  {
    version: "0.1.8",
    date: "2026-11-28",
    items: ["Instrumented and accelerated web push delivery."],
  },
  {
    version: "0.1.7",
    date: "2026-11-28",
    items: ["Polished the web shell and feedback UI."],
  },
  {
    version: "0.1.6",
    date: "2026-11-28",
    items: [
      "Fit the signed-in shell to phone viewports.",
      "Gamified the web board with routines and installable push.",
      "Polished the web shell, account, feedback and push setup.",
    ],
  },
  {
    version: "0.1.5",
    date: "2026-11-25",
    items: ["Locked shell navigation and item actions with tests."],
  },
  {
    version: "0.1.4",
    date: "2026-11-25",
    items: ["Groups, routings and the activity split across web, Apple and Android."],
  },
  {
    version: "0.1.3",
    date: "2026-11-20",
    items: ["Public release: tasks, downloads and the MCP server."],
  },
  {
    version: "0.1.0",
    date: "2026-11-20",
    items: ["First tagged release."],
  },
];
