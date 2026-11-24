import type { SVGProps } from "react";
export function Icon({
  name,
  ...props
}: SVGProps<SVGSVGElement> & {
  name:
    | "smile"
    | "reply"
    | "copy"
    | "check"
    | "more"
    | "down"
    | "bookmark"
    | "chat"
    | "back"
    | "send"
    | "settings"
    | "phone"
    | "group"
    | "hash"
    | "plus"
    | "search"
    | "file"
    | "download"
    | "image"
    | "close"
    | "chevron"
    | "home"
    | "link"
    | "attach"
    | "at"
    | "lock"
    | "clock";
}) {
  const paths = {
    clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2",
    smile:
      "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M8 14s1.5 3 4 3 4-3 4-3M8 9h.01M16 9h.01",
    reply: "m9 5-6 6 6 6M3 11h10a8 8 0 0 1 8 8",
    copy: "M9 9h12v12H9ZM5 15H3V3h12v2",
    check: "m5 12 4 4L19 6",
    more: "M5 12h.01M12 12h.01M19 12h.01",
    down: "M12 4v16m-6-6 6 6 6-6",
    bookmark: "M6 3h12v18l-6-4-6 4Z",
    hash: "M10 3 8 21M16 3l-2 18M4 9h17M3 15h17",
    plus: "M12 5v14M5 12h14",
    search: "m21 21-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
    file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8ZM14 2v6h6M8 13h8M8 17h5",
    download: "M12 3v12m-5-5 5 5 5-5M5 17v4h14v-4",
    image: "M3 3h18v18H3Zm0 14 6-6 4 4 3-3 5 5M8 7h.01",
    close: "m6 6 12 12M6 18 18 6",
    chevron: "m8 10 4 4 4-4",
    home: "m3 10 9-7 9 7v11h-7v-7h-4v7H3Z",
    link: "M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2",
    attach: "m9 12 6-6a3 3 0 0 1 4 4L9 20a5 5 0 0 1-7-7L13 2M6 15l9-9",
    at: "M16 8v6a2 2 0 0 0 4 0v-2a8 8 0 1 0-3 6M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
    lock: "M6 10h12v11H6ZM8 10V6a4 4 0 0 1 8 0v4",
    chat: "M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7A8.4 8.4 0 0 1 4 11.5a8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z",
    back: "M19 12H5m6-6-6 6 6 6",
    send: "m5 12 7-7 7 7M12 5v14",
    settings: "M4 7h16M4 17h16M8 4v6m8 4v6",
    phone:
      "M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3 15h2",
    group:
      "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  };
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d={paths[name]} />
    </svg>
  );
}
