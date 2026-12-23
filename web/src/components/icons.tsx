import type { ReactNode } from 'react';

const ICONS: Record<string, ReactNode> = {
  home: <path d="M3.5 10.8 12 3.8l8.5 7v8.4a1.3 1.3 0 0 1-1.3 1.3h-4.7v-5.8H9.5v5.8H4.8a1.3 1.3 0 0 1-1.3-1.3z" />,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  wallet: <><rect x="3.5" y="6" width="17" height="13" rx="3" /><path d="M3.5 10h17M15.5 14.5h2" /></>,
  target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="0.9" fill="currentColor" /></>,
  sliders: <><path d="M4 7h8M16 7h4M4 17h4M12 17h8M4 12h2M10 12h10" /><circle cx="14" cy="7" r="2" /><circle cx="10" cy="17" r="2" /><circle cx="8" cy="12" r="2" /></>,
  checklist: <><path d="M4 6.5l1.8 1.8L9 5M4 12.5l1.8 1.8L9 11M4 18.5l1.8 1.8L9 17M12.5 7H20M12.5 13H20M12.5 19H20" /></>,
  people: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3 19.5c0-3.2 2.7-5.2 6-5.2s6 2 6 5.2" /><circle cx="17" cy="9.5" r="2.4" /><path d="M16 14.6c2.8.1 5 1.8 5 4.6" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  xmark: <path d="M6 6l12 12M18 6 6 18" />,
  check: <path d="M4.5 12.5l5 5 10-11" />,
  chevronLeft: <path d="M14.5 5 7.5 12l7 7" />,
  chevronRight: <path d="M9.5 5l7 7-7 7" />,
  chevronDown: <path d="M5 9.5l7 7 7-7" />,
  chevronUp: <path d="M5 14.5l7-7 7 7" />,
  trash: <path d="M4 7h16M9 7V4.5h6V7M6.5 7l.8 12.2a1.5 1.5 0 0 0 1.5 1.3h6.4a1.5 1.5 0 0 0 1.5-1.3L18.5 7M10 11v5.5M14 11v5.5" />,
  pencil: <><path d="M4 20l4.2-.9L19 8.3a2.2 2.2 0 0 0-3.1-3.1L5.1 16z" /><path d="M14.5 6.5l3 3" /></>,
  flame: <path d="M12 3c.8 3 5 4.6 5 9a5 5 0 0 1-10 0c0-1.7.7-3 1.8-4 .2 1.2.8 2 1.7 2.5C10.6 8 11.2 5.4 12 3z" />,
  trophy: <><path d="M8 4h8v5.5a4 4 0 0 1-8 0z" /><path d="M8 6H5a2 2 0 0 0 2 3.2h1M16 6h3a2 2 0 0 1-2 3.2h-1M12 13.5V17M8.5 20h7M9.5 17h5v3h-5z" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5V17" /></>,
  share: <path d="M12 3.5v12M8 7l4-3.5L16 7M6 11.5v7A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5v-7" />,
  refresh: <><path d="M19.5 12a7.5 7.5 0 0 1-13 5.1M4.5 12a7.5 7.5 0 0 1 13-5.1" /><path d="M17.5 3.5v3.6h-3.6M6.5 20.5v-3.6h3.6" /></>,
  download: <path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 19.5h14" />,
  printer: <><path d="M7 8V4h10v4M7 17H5a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 5 9h14a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 19 17h-2" /><rect x="7" y="14" width="10" height="6.5" rx="1" /></>,
  bell: <><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></>,
  shield: <><path d="M12 3.5 5 6v5.5c0 4.3 2.8 7.4 7 9 4.2-1.6 7-4.7 7-9V6z" /><path d="M9 12l2.2 2.2L15.2 10" /></>,
  wifiOff: <><path d="M3.5 4l17 17" /><path d="M5.5 10.5a10 10 0 0 1 3.8-2.2M13.3 8.4a10 10 0 0 1 5.2 2.1M8.2 14a6 6 0 0 1 2.6-1.6M14.5 13.2a6 6 0 0 1 1.3 1.2M12 18.8h.01" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8h.01" /></>,
  logout: <path d="M10 4.5H6.5A1.5 1.5 0 0 0 5 6v12a1.5 1.5 0 0 0 1.5 1.5H10M14.5 8l4 4-4 4M18.5 12H9.5" />,
  undo: <><path d="M8 5 4 8.8l4 3.8" /><path d="M4 8.8h9.5a5.2 5.2 0 0 1 0 10.4H10" /></>,
  arrowUp: <path d="M12 19V5M6 11l6-6 6 6" />,
  arrowDown: <path d="M12 5v14M6 13l6 6 6-6" />,
  gift: <><rect x="4" y="8.5" width="16" height="4" rx="1" /><path d="M5.5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-6.5M12 8.5v12M12 8.5C10.2 4.8 6 5.3 6.5 7.3c.4 1.5 3.2 1.2 5.5 1.2zM12 8.5c1.8-3.7 6-3.2 5.5-1.2-.4 1.5-3.2 1.2-5.5 1.2z" /></>,
  star: <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.2 1 5.9L12 17l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6" /></>,
  moon: <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" />,
  device: <><rect x="6" y="2.8" width="12" height="18.4" rx="3" /><path d="M10.5 18h3" /></>,
  sparkles: <path d="M12 3.5l1.6 4.4 4.4 1.6-4.4 1.6L12 15.5l-1.6-4.4L6 9.5l4.4-1.6zM18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />,
  history: <><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 8.8" /><path d="M4.5 4.8v4h4M12 8v4.3l2.8 1.7" /></>,
};

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 22,
  className,
  strokeWidth = 1.8,
}: {
  name: IconName;
  size?: number;
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  );
}
