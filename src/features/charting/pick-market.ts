/**
 * The "which market?" list for indicators that compare two markets.
 *
 * Vela's settings window asks its host for this (setSymbolPicker); without it
 * you'd have to type our market codes. Only Jaguar's own markets are offered.
 * Plain DOM, because it opens on top of Vela's window, outside React.
 */
import { MARKETS } from "@/features/market/symbols";

export function pickMarket(current: string, onPick: (symbol: string) => void) {
  const box = document.createElement("dialog");
  box.setAttribute("aria-label", "Pick a market to compare with");
  box.className =
    "bg-surface text-foreground border-border m-auto max-h-[60vh] w-64 overflow-y-auto rounded-lg border p-2 shadow-xl backdrop:bg-black/20";
  const title = document.createElement("p");
  title.className = "px-2 pt-1 pb-2 text-[12px] font-semibold";
  title.textContent = "Compare with";
  box.append(title);
  for (const m of MARKETS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className =
      "hover:bg-foreground/5 flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-[12px]" +
      (m.symbol === current ? " bg-brand/10 text-brand-ink font-semibold" : "");
    const name = document.createElement("span");
    name.textContent = m.displayName;
    const more = document.createElement("span");
    more.className = "text-muted text-[11px] font-normal";
    more.textContent = m.name;
    b.append(name, more);
    b.onclick = () => {
      box.close();
      onPick(m.symbol);
    };
    box.append(b);
  }
  box.onclick = (e) => e.target === box && box.close(); // a click outside the list
  box.onclose = () => box.remove();
  document.body.append(box);
  box.showModal();
}
