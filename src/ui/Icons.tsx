const P = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
export const IClock = () => <svg {...P}><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2M9 2h6" /></svg>
export const IMoon = () => <svg {...P}><path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z" /></svg>
export const ISun = () => <svg {...P}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" /></svg>
export const IUp = () => <svg {...P}><path d="M7 17L17 7M9 7h8v8" /></svg>
export const IX = () => <svg {...P}><path d="M6 6l12 12M18 6L6 18" /></svg>
export const IUndo = () => <svg {...P}><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 010 12h-3" /></svg>
export const IMic = () => <svg {...P} width={36} height={36}><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0014 0M12 18v4" /></svg>
export const IGear = () => <svg {...P}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" /></svg>
export const IPlus = () => <svg {...P}><path d="M12 5v14M5 12h14" /></svg>
