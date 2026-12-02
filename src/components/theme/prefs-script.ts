/**
 * Saved UI preferences that must apply BEFORE first paint (no flash):
 *   - theme:   <html class="dark">
 *   - sidebar: <html data-sidebar="collapsed">. With no saved choice, tablets
 *     (narrower than 1024px) start collapsed so the chart gets the room.
 *
 * A plain module (not "use client") so the server root layout can read these
 * strings; the client components that change the preferences import the same keys.
 */
export const THEME_STORAGE_KEY = "jaguar-theme";
export const SIDEBAR_STORAGE_KEY = "jaguar-sidebar";

/** Runs synchronously in <head>. Keep it tiny and never let it throw. */
export const PREFS_SCRIPT =
  `try{var d=document.documentElement;` +
  `if(localStorage.getItem("${THEME_STORAGE_KEY}")==="dark")d.classList.add("dark");` +
  `var sb=localStorage.getItem("${SIDEBAR_STORAGE_KEY}");if(sb==="collapsed"||sb==="hidden")d.dataset.sidebar=sb;` +
  `else if(!sb&&window.innerWidth<1024)d.dataset.sidebar="collapsed"` +
  `}catch(e){}`;
