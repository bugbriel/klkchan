import type { SVGProps } from "react";

const paths = {
  home: "M3 10 12 3l9 7v11h-6v-7H9v7H3Z",
  explore: "m16 8-3 5-5 3 3-5Z M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20",
  communities: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M17 4a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87",
  megaphone: "m3 9 16-5v16L3 15Z M3 9v6 M7 16l1 5h4l-2-4 M22 9v6",
  search: "M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15 M16 16l5 5",
  eye: "M2 12Q12 -3 22 12Q12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  eyeOff: "M3 3l18 18 M9 5.2Q16 2.8 22 12q-1.3 2-3 3.6 M6 6.9Q3.8 9 2 12q7.5 11.3 15.3 5.3 M10 10a3 3 0 0 0 4 4",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4",
  up: "m6 14 6-6 6 6",
  down: "m6 10 6 6 6-6",
  comment: "M21 11a9 9 0 0 1-9 9H3l2-5a9 9 0 1 1 16-4Z",
  share: "M12 16V3 M7 8l5-5 5 5 M5 12v9h14v-9",
  plus: "M12 5v14 M5 12h14",
  bookmark: "M6 3h12v18l-6-4-6 4Z",
  moon: "M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10Z",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5 19 19 M5 19l1.5-1.5 M17.5 6.5 19 5",
  flame: "M12 22c4 0 7-3 7-7 0-3-2-5-3-7-1 2-2 3-4 3 0-4-1-6-3-9-1 4-4 6-4 12 0 4 3 8 7 8Z",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2",
  trophy: "M8 21h8 M12 17v4 M7 4h10v5a5 5 0 0 1-10 0Z M7 6H4v2a3 3 0 0 0 3 3 M17 6h3v2a3 3 0 0 1-3 3",
  rows: "M3 6h18 M3 12h18 M3 18h18",
  card: "M4 4h16v7H4Z M4 14h16v6H4Z",
  link: "M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1 M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1",
  image: "M3 5h18v14H3Z M8 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3 M21 16l-5-5-8 8",
  text: "M4 6h16 M4 10h16 M4 14h10 M4 18h7",
  flag: "M5 21V4 M5 4h12l-2 4 2 4H5",
  minus: "M5 12h14",
  user: "M20 21v-2a7 7 0 0 0-7-7h-2a7 7 0 0 0-7 7v2 M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8",
  logout: "M10 17l5-5-5-5 M15 12H3 M13 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6",
  key: "M14 8a5 5 0 1 1 1 4l-8 8H4v-3l8-8a5 5 0 0 1 2-1",
  pencil: "M4 20h4L20 8l-4-4L4 16Z M14 6l4 4",
  trash: "M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v5 M14 11v5",
  reply: "M9 14 4 9l5-5 M4 9h9a7 7 0 0 1 7 7v4",
  check: "m5 12 5 5 9-10",
  mask: "M3 5c6-2.5 12-2.5 18 0v6c0 5-4 9-9 9s-9-4-9-9Z M8 10h2 M14 10h2 M9 14c2 1.5 4 1.5 6 0",
} as const;
export type IconName = keyof typeof paths;
export default function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: IconName }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><path d={paths[name]} /></svg>;
}
