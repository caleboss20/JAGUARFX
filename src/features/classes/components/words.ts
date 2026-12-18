/** Small bits of wording the class screens share. */

/** "Fri, 18 Dec" */
export const shortDay = (t: number) =>
  new Date(t).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** "1 student", "4 students" */
export const studentCount = (n: number) => `${n} ${n === 1 ? "student" : "students"}`;
