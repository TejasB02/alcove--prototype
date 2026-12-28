const paths = {
  back: "M19 12H5m6-6-6 6 6 6",
  next: "M5 12h14m-6-6 6 6-6 6",
  close: "M6 6l12 12M18 6 6 18",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  check: "m5 12.5 4.5 4.5L19 7.5",
  alert: "M12 8v5m0 3.2v.1M12 3.5 21 19.5H3z",
  undo: "M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-3",
  redo: "m16 5 4 4-4 4m4-4H10a5.5 5.5 0 0 0 0 11h3",
  turn: "M20 11a8 8 0 1 0-2.3 6.6M20 5v6h-6",
  reset: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5",
  remove: "M5 7h14M10 7V4.5h4V7m-7.5 0 .8 12.5h9.4L17.5 7M10.2 10.5v5.5m3.6-5.5v5.5",
  expand: "M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7",
  chat: "M4.5 5h15v11H11l-4.5 3.5V16h-2z",
  mic: "M12 3.5a2.8 2.8 0 0 1 2.8 2.8v5.2a2.8 2.8 0 0 1-5.6 0V6.3A2.8 2.8 0 0 1 12 3.5zM6 11.5a6 6 0 0 0 12 0M12 17.5v3",
  send: "M12 19V5m-6 6 6-6 6 6",
  search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zm4.8-1.7L20 20",
  room: "M4 10.5 12 4l8 6.5V20H4zM9.5 20v-6h5v6",
  sofa: "M5 11V8.5A2.5 2.5 0 0 1 7.5 6h9A2.5 2.5 0 0 1 19 8.5V11M3.5 11.5A1.5 1.5 0 0 1 6.5 12v2h11v-2a1.5 1.5 0 0 1 3-.5V18h-17zM6 18v1.5m12-1.5v1.5",
  cube: "m12 3.5 7.5 4.2v8.6L12 20.5l-7.5-4.2V7.7zM4.5 7.7 12 12l7.5-4.3M12 12v8.5",
  upload: "M12 15.5V4.5m-4.5 4L12 4.5l4.5 4M4.5 15.5V19h15v-3.5",
  ruler: "M3.5 8.5h17v7h-17zM7.5 8.5v3m4.5-3v4m4.5-4v3",
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
