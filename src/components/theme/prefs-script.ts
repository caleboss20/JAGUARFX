/**
 * Saved UI preferences that must apply BEFORE first paint (no flash):
 *   - theme:   <html class="dark">, or <html class="light"> when light was
 *              picked on purpose (the public site is dark unless you choose light)
 *   - sidebar: <html data-sidebar="collapsed">. With no saved choice, tablets
 *     (narrower than 1024px) and the Trade page start collapsed so the chart
 *     gets the room.
 *
 * A plain module (not "use client") so the server root layout can read these
 * strings; the client components that change the preferences import the same keys.
 */
export const THEME_STORAGE_KEY = "jaguar-theme";
export const SIDEBAR_STORAGE_KEY = "jaguar-sidebar";

/** Runs synchronously in <head>. Keep it tiny and never let it throw. */
export const PREFS_SCRIPT =
  `try{var d=document.documentElement;` +
  `var th=localStorage.getItem("${THEME_STORAGE_KEY}");if(th==="dark")d.classList.add("dark");else if(th==="light")d.classList.add("light");` +
  `var sb=localStorage.getItem("${SIDEBAR_STORAGE_KEY}");if(sb==="collapsed"||sb==="hidden")d.dataset.sidebar=sb;` +
  `else if(!sb&&(window.innerWidth<1024||location.pathname==="/trade"))d.dataset.sidebar="collapsed"` +
  `}catch(e){}`;
