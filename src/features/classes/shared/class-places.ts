/**
 * Where a mentor or a student can be on the Class page, as web addresses. Each place has its
 * own, so the browser's back and forward buttons work and a reload stays put.
 *
 *   /class                         the dashboard (or the welcome page)
 *   /class?view=new                the form for a new class
 *   /class?class=ID                one class; &student=ID opens on that student
 *   ...&task=ID                    on that assignment
 *   ...&use=ID                     setting a new one from the library
 *   /class?view=library            saved assignments
 *   /class?class=ID&view=settings  that class's settings
 *   /class?view=trade&class=ID&student=ID&trade=ID   one trade on its chart
 *   /class?view=progress           students over time; &class and &student narrow it
 *   /class?view=students           every student of every class
 *   /class?view=learning           a class they joined; &class=ID picks one, &tab=messages
 *   /class?view=teach              what a class does for a mentor, before their first one
 *   ...&example=1                  the same places with the made-up classes
 */
export type Place =
  | { at: "dashboard"; example: boolean }
  | { at: "new" }
  | {
      at: "class";
      classId: string;
      student?: string;
      task?: string;
      use?: string;
      example: boolean;
    }
  | { at: "settings"; classId: string }
  | { at: "trade"; classId: string; student: string; trade: string; example: boolean }
  | { at: "library" }
  | { at: "teach" }
  | { at: "students"; example: boolean }
  | { at: "learning"; classId?: string; tab?: "class" | "messages"; example: boolean }
  | { at: "progress"; classId?: string; student?: string; example: boolean };

const PAGE = "/class";

/** Reads an address. One that makes no sense is the dashboard, never an error. */
export function placeOf(params: URLSearchParams): Place {
  const classId = params.get("class");
  const view = params.get("view");
  const student = params.get("student") ?? undefined;
  const example = params.get("example") === "1";
  if (view === "library") return { at: "library" };
  if (view === "teach") return { at: "teach" };
  if (view === "students") return { at: "students", example };
  if (view === "learning") {
    const tab = params.get("tab") === "messages" ? "messages" : "class";
    return { at: "learning", classId: classId ?? undefined, tab, example };
  }
  const trade = params.get("trade");
  if (view === "trade" && classId && student && trade)
    return { at: "trade", classId, student, trade, example };
  if (view === "progress")
    return { at: "progress", classId: classId ?? undefined, student, example };
  if (classId && view === "settings" && !example) return { at: "settings", classId };
  if (classId) {
    const task = params.get("task") ?? undefined;
    const use = params.get("use") ?? undefined;
    return { at: "class", classId, student, task, use, example };
  }
  return view === "new" ? { at: "new" } : { at: "dashboard", example };
}

/** The other way round. Every link is made here, so no screen writes an address by hand. */
export function addressOf(place: Place): string {
  const params = new URLSearchParams();
  if ("classId" in place && place.classId) params.set("class", place.classId);
  if ("student" in place && place.student) params.set("student", place.student);
  if (place.at === "trade") params.set("trade", place.trade);
  if (place.at === "class" && place.task) params.set("task", place.task);
  if (place.at === "class" && place.use) params.set("use", place.use);
  if (place.at !== "class" && place.at !== "dashboard") params.set("view", place.at);
  if (place.at === "learning" && place.tab === "messages") params.set("tab", place.tab);
  if ("example" in place && place.example) params.set("example", "1");
  const query = params.toString();
  return query ? `${PAGE}?${query}` : PAGE;
}

/** What a mentor sends to students. `origin` is this site's own address. */
export const joinLink = (origin: string, linkToken: string) => `${origin}/join/${linkToken}`;
