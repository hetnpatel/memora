const P = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
export const IClock = () => <svg {...P}><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2M9 2h6" /></svg>
export const IMoon = () => <svg {...P}><path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z" /></svg>
export const ISun = () => <svg {...P}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" /></svg>
export const IUp = () => <svg {...P}><path d="M7 17L17 7M9 7h8v8" /></svg>
export const IX = () => <svg {...P}><path d="M6 6l12 12M18 6L6 18" /></svg>
export const IUndo = () => <svg {...P}><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 010 12h-3" /></svg>
export const IMic = () => <svg {...P} width={36} height={36}><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0014 0M12 18v4" /></svg>
export const IGear = () => <svg {...P}><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></svg>
export const IChart = () => <svg {...P}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
export const IFlame = () => <svg {...P} width={16} height={16}><path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-9-1 2-2 3-4 3 0-3-1-5-3-7 0 4-5 7-5 13 0 4 3 7 7 7z" /></svg>
export const IOrbit = () => <svg {...P}><circle cx="12" cy="12" r="2.5" /><ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-25 12 12)" /><circle cx="20" cy="8" r="1.6" /></svg>
export const IPlus = () => <svg {...P}><path d="M12 5v14M5 12h14" /></svg>
export const ISearch = () => <svg {...P}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></svg>
