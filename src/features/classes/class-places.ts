/**
 * Where a mentor can be on the Class page, as web addresses. Each place has its
 * own, so the browser's back and forward buttons work and a reload stays put.
 *
 *   /class                         the dashboard (or the welcome page)
 *   /class?view=new                the form for a new class
 *   /class?class=ID                one class; &student=ID opens on that student
 *   /class?class=ID&view=settings  that class's settings
 *   /class?view=progress           students over time; &class and &student narrow it
 *   ...&example=1                  the same places with the made-up classes
 */
export type Place =
  | { at: "dashboard"; example: boolean }
  | { at: "new" }
  | { at: "class"; classId: string; student?: string; example: boolean }
  | { at: "settings"; classId: string }
  | { at: "progress"; classId?: string; student?: string; example: boolean };

const PAGE = "/class";

export function placeOf(params: URLSearchParams): Place {
  const classId = params.get("class");
  const view = params.get("view");
  const student = params.get("student") ?? undefined;
  const example = params.get("example") === "1";
  if (view === "progress")
    return { at: "progress", classId: classId ?? undefined, student, example };
  if (classId && view === "settings" && !example) return { at: "settings", classId };
  if (classId) return { at: "class", classId, student, example };
  return view === "new" ? { at: "new" } : { at: "dashboard", example };
}

export function addressOf(place: Place): string {
  const params = new URLSearchParams();
  if ("classId" in place && place.classId) params.set("class", place.classId);
  if ("student" in place && place.student) params.set("student", place.student);
  if (place.at !== "class" && place.at !== "dashboard") params.set("view", place.at);
  if ("example" in place && place.example) params.set("example", "1");
  const query = params.toString();
  return query ? `${PAGE}?${query}` : PAGE;
}

/** What a mentor sends to students. `origin` is this site's own address. */
export const joinLink = (origin: string, linkToken: string) => `${origin}/join/${linkToken}`;
