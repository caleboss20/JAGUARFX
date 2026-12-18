/** Small bits of wording the class screens share. */

/** "Fri, 18 Dec", on this device's calendar or the class's. */
export const shortDay = (t: number, timeZone?: string) =>
  new Date(t).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone,
  });

/** "18:00", on this device's clock or the class's. */
export const clockTime = (t: number, timeZone?: string) =>
  new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });

/** "1 student", "4 students" */
export const studentCount = (n: number) => `${n} ${n === 1 ? "student" : "students"}`;

/** "30 days", or "Until I change it". */
export const inviteLength = (days: number | null) =>
  days === null ? "Until I change it" : `${days} days`;
