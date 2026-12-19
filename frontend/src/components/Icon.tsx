import type { SVGProps } from "react";

const paths = {
  home: "M3 10 12 3l9 7v11h-6v-7H9v7H3Z",
  explore: "m16 8-3 5-5 3 3-5Z M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20",
  communities: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M17 4a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87",
  megaphone: "m3 9 16-5v16L3 15Z M3 9v6 M7 16l1 5h4l-2-4 M22 9v6",
  search: "M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15 M16 16l5 5",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4",
  up: "m6 14 6-6 6 6",
  down: "m6 10 6 6 6-6",
  comment: "M21 11a9 9 0 0 1-9 9H3l2-5a9 9 0 1 1 16-4Z",
  share: "M12 16V3 M7 8l5-5 5 5 M5 12v9h14v-9",
  plus: "M12 5v14 M5 12h14",
  user: "M20 21v-2a7 7 0 0 0-7-7h-2a7 7 0 0 0-7 7v2 M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8",
  logout: "M10 17l5-5-5-5 M15 12H3 M13 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6",
  key: "M14 8a5 5 0 1 1 1 4l-8 8H4v-3l8-8a5 5 0 0 1 2-1",
} as const;
export type IconName = keyof typeof paths;
export default function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: IconName }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><path d={paths[name]} /></svg>;
}
