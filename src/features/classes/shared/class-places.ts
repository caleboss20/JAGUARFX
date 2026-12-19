/**
 * Where a mentor or a student can be on the Class page, as web addresses. Each place has its
 * own, so the browser's back and forward buttons work and a reload stays put.
 *
 *   /class                         the dashboard (or the welcome page)
 *   /class?view=new                the form for a new class
 *   /class?class=ID                one class, on its Today tab; &student=ID opens on that student
 *   ...&task=ID                    on that assignment
 *   /class?class=ID&view=assignments   its Assignments tab: posted, drafts, saved ones
 *   ...&new=1                      with the form for a new one; &use=ID starts it from a saved
 *                                  one, &draft=ID carries on with a draft
 *   /class?class=ID&view=posts     its Posts tab; &new=1 with the form for a new one
 *   /class?class=ID&view=students  its Students tab (without a class: every student)
 *   /class?view=library            saved assignments (now on each class's Assignments tab)
 *   /class?class=ID&view=settings  that class's settings
 *   /class?view=trade&class=ID&student=ID&trade=ID   one trade on its chart; &fix=new makes its
 *                                  corrected version, &fix=ID opens one that was sent
 *   /class?view=progress           students over time; &class and &student narrow it
 *   /class?view=students           every student of every class
 *   /class?view=learning           a class they joined; &class=ID picks one, &tab=posts or
 *                                  &tab=messages,
 *                                  &trade=ID opens one of their own trades on its chart,
 *                                  &fix=ID a corrected chart
 *   /class?view=teach              what a class does for a mentor, before their first one
 *   /class?view=register           registering as a mentor, and how to be verified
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
      /** Today (left out), Assignments or Posts. */
      tab?: "assignments" | "posts";
      /** The form for a new assignment or post is open. */
      adding?: boolean;
      /** The draft open in that form. */
      draft?: string;
      example: boolean;
    }
  | { at: "settings"; classId: string }
  | {
      at: "trade";
      classId: string;
      student: string;
      trade: string;
      /** A corrected version of it, or NEW_FIX to make one. */
      fix?: string;
      example: boolean;
    }
  | { at: "library" }
  | { at: "teach" }
  | { at: "register" }
  | { at: "students"; classId?: string; example: boolean }
  | {
      at: "learning";
      classId?: string;
      tab?: "class" | "posts" | "messages";
      /** One of their own trades, on its chart. */
      trade?: string;
      /** A corrected chart the mentor sent. */
      fix?: string;
      example: boolean;
    }
  | { at: "progress"; classId?: string; student?: string; example: boolean };

const PAGE = "/class";

/** Reads an address. One that makes no sense is the dashboard, never an error. */
export function placeOf(params: URLSearchParams): Place {
  const classId = params.get("class");
  const view = params.get("view");
  const student = params.get("student") ?? undefined;
  const example = params.get("example") === "1";
  const fix = params.get("fix");
  if (view === "library") return { at: "library" };
  if (view === "teach") return { at: "teach" };
  if (view === "register") return { at: "register" };
  if (view === "students") return { at: "students", classId: classId ?? undefined, example };
  if (view === "learning") {
    const asked = params.get("tab");
    const tab = asked === "messages" || asked === "posts" ? asked : "class";
    const place: Place = { at: "learning", classId: classId ?? undefined, tab, example };
    const trade = params.get("trade");
    if (trade && classId) place.trade = trade;
    if (fix && classId) place.fix = fix;
    return place;
  }
  const trade = params.get("trade");
  if (view === "trade" && classId && student && trade)
    return { at: "trade", classId, student, trade, example, ...(fix && { fix }) };
  if (view === "progress")
    return { at: "progress", classId: classId ?? undefined, student, example };
  if (classId && view === "settings" && !example) return { at: "settings", classId };
  if (classId) {
    const task = params.get("task") ?? undefined;
    const use = params.get("use") ?? undefined;
    const draft = params.get("draft") ?? undefined;
    const place: Place = { at: "class", classId, student, task, use, example };
    if (view === "assignments" || view === "posts") place.tab = view;
    // A saved one or a draft to start from means the form is open.
    if (params.get("new") === "1" || use || draft) place.adding = true;
    if (draft) place.draft = draft;
    return place;
  }
  return view === "new" ? { at: "new" } : { at: "dashboard", example };
}

/** The other way round. Every link is made here, so no screen writes an address by hand. */
export function addressOf(place: Place): string {
  const params = new URLSearchParams();
  if ("classId" in place && place.classId) params.set("class", place.classId);
  if ("student" in place && place.student) params.set("student", place.student);
  if (place.at === "trade") params.set("trade", place.trade);
  if (place.at === "learning" && place.trade) params.set("trade", place.trade);
  if ((place.at === "learning" || place.at === "trade") && place.fix) params.set("fix", place.fix);
  if (place.at === "class" && place.task) params.set("task", place.task);
  if (place.at === "class" && place.use) params.set("use", place.use);
  if (place.at === "class" && place.draft) params.set("draft", place.draft);
  if (place.at === "class" && place.adding && !place.use && !place.draft) params.set("new", "1");
  if (place.at === "class" && place.tab) params.set("view", place.tab);
  if (place.at !== "class" && place.at !== "dashboard") params.set("view", place.at);
  if (place.at === "learning" && place.tab && place.tab !== "class") params.set("tab", place.tab);
  if ("example" in place && place.example) params.set("example", "1");
  const query = params.toString();
  return query ? `${PAGE}?${query}` : PAGE;
}

/** What a mentor sends to students. `origin` is this site's own address. */
export const joinLink = (origin: string, linkToken: string) => `${origin}/join/${linkToken}`;
