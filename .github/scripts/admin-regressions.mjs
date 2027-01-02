import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";

const read = (path) => readFileSync(path, "utf8");
const worker = read("worker/index.js");
const shell = read("docs/js/admin-shell.js");
const modules = read("docs/modules.html");
const attendance = read("docs/attendance.html");
const members = read("docs/members.html");
const quiz = read("docs/quiz-builder.html");
const approvals = read("docs/approvals.html");
const donations = read("docs/donations.html");

// Every API route dispatcher must remain at the fetch-handler level.
// This catches valid-JavaScript mistakes where one route group accidentally
// becomes nested inside another route's condition.
const markers = [];
for (const pattern of [
  /if\(p===/g,
  /let attendanceRoute=/g,
  /let memberIdRoute=/g,
  /const quizSubmit=/g,
  /const biblePublish=/g,
  /let notificationReview=/g,
  /let transferReview=/g,
  /let review=/g,
  /let adminEdit=/g,
  /let adminPermRoute=/g,
  /let moduleRecordRoute=/g,
  /let mm=p\.match/g
]) {
  for (const match of worker.matchAll(pattern)) markers.push(match.index);
}
markers.sort((a, b) => a - b);

function routeDepths(source, positions) {
  const wanted = new Set(positions);
  const result = [];
  let depth = 0, state = "code", escaped = false;
  for (let i = 0; i < source.length; i++) {
    if (wanted.has(i)) result.push({ index: i, depth });
    const ch = source[i], next = source[i + 1];
    if (state === "single" || state === "double" || state === "template") {
      if (escaped) { escaped = false; continue; }
      if (ch === "\\") { escaped = true; continue; }
      if ((state === "single" && ch === "'") ||
          (state === "double" && ch === '"') ||
          (state === "template" && ch === "`")) state = "code";
      continue;
    }
    if (state === "line") { if (ch === "\n") state = "code"; continue; }
    if (state === "block") { if (ch === "*" && next === "/") { state = "code"; i++; } continue; }
    if (ch === "'") { state = "single"; continue; }
    if (ch === '"') { state = "double"; continue; }
    if (ch === "`") { state = "template"; continue; }
    if (ch === "/" && next === "/") { state = "line"; i++; continue; }
    if (ch === "/" && next === "*") { state = "block"; i++; continue; }
    if (ch === "{") depth++;
    if (ch === "}") depth--;
  }
  return result;
}
const depths = routeDepths(worker, markers);
assert.equal(depths.length, markers.length, "All route markers must be inspected");
assert(depths.every(x => x.depth === 3),
  "An API route is nested inside another condition; expected route depth 3, got " +
  JSON.stringify(depths.filter(x => x.depth !== 2)));

// Regression: Bible import endpoints must be outside and before the Sheets status route.
const bibleRoute = worker.indexOf('if(p==="/api/admin/bible/translations"');
const sheetsStatusRoute = worker.indexOf('if(p==="/api/storage/status"');
assert(bibleRoute >= 0 && bibleRoute < sheetsStatusRoute,
  "Bible translation import routes must be reachable independently of Sheets status");
assert.equal(worker.split('if(p==="/api/storage/status"').length - 1, 1,
  "There must be exactly one Sheets storage status route");

// Regression: Small Admin member listing must read the selected permission field.
assert(worker.includes('if(!perm?.can_view)return out({error:"Access denied"},403,h)'),
  "Members GET permission check must use can_view");

// Regression: a newly-created UPI configuration must preserve an INACTIVE selection.
assert(worker.includes('b.status==="INACTIVE"?"INACTIVE":"ACTIVE"'),
  "New UPI settings must honor the selected status");

// Regression: finance event picker and finance list must use the configured Sheets store.
assert(worker.includes('table:"Events",filters:{church_id:churchId}'),
  "Finance event picker must read Events from Google Sheets when Sheets storage is enabled");
assert(worker.includes('const titles=new Map((eventData.items||[]).map(x=>[String(x.id),x.title||""]))'),
  "Finance records must hydrate event titles from Google Sheets");

// Regression: the multi-question builder must use explicit MCQ choices and a correct-choice selector.
assert(quiz.includes("function addChoice(card,value='')") && quiz.includes('class="optionsList"'),
  "Quiz builder must create individual MCQ choice inputs");
assert(quiz.includes('class="correctOption"') && quiz.includes("Which choice is correct?"),
  "Quiz builder must require an explicit correct MCQ choice");
assert(quiz.includes("q.answer_options.some(x=>x.toLowerCase()===q.correct_answer.toLowerCase())"),
  "Quiz builder must validate that the correct answer belongs to the supplied choices");
assert(quiz.includes("Each multiple-choice question can have up to 8 choices"),
  "Quiz builder must enforce its maximum choice count");

// Regression: quiz management uses the dedicated multi-question builder.
assert(!modules.includes("keys:['quizzes','prayer_requests','notifications']"),
  "Legacy single-question quiz form must not remain in Church content");

// Regression: role-aware navigation exposes the right content tools.
assert(shell.includes("'modules.html':main||anyContent"));
assert(shell.includes("'quiz-builder.html':main||canUse('quizzes')"));
assert(shell.includes("'bible-import.html':main"));
assert(shell.includes("'donations.html':main"));
assert(shell.includes("'media','prayer_requests'"));
assert(shell.includes("link.hidden=!access[file]"));

// Regression: transfer-only Small Admin flow must not call Main-Admin-only notifications API.
assert(approvals.includes("if(me.role==='MAIN_ADMIN'){await loadNotifications();}else"));
assert(approvals.includes("switchTab('transfers')"));
assert(approvals.includes("const canReview=me.role==='MAIN_ADMIN'"));

// Regression: member edit confirmation must retain the original mode.
assert(members.includes("const wasEditing=!!editing;"));
assert(donations.includes("status:$('status').value"),
  "Donation form must send the selected active/inactive status");


// Regression: role scope is tied to the currently selected church.
assert(modules.includes("const permission=permissionFor(key,activeChurchId())"));
assert(attendance.includes("churches=me.role==='MAIN_ADMIN'?available:available.filter"));
assert(approvals.includes("const memberChurches=me.role==='MAIN_ADMIN'?churches:churches.filter"));

// Regression: transfers and donation settings remain role-scoped at the UI and API layers.
assert(shell.includes("'approvals.html':main||(canView('members')&&canEdit('members'))"));
assert(shell.includes("const canUse=(key)=>perms.some(p=>p.module_key===key&&(p.can_view||p.can_create))"));
assert(worker.includes('if(key==="donations"&&u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h)'));


function htmlFiles(dir) {
  return readdirSync(dir, {withFileTypes:true}).flatMap(entry => {
    const full=join(dir,entry.name);
    return entry.isDirectory()?htmlFiles(full):(extname(entry.name).toLowerCase()===".html"?[full]:[]);
  });
}
for (const page of htmlFiles("docs")) {
  const html=read(page);
  for (const match of html.matchAll(/\\b(?:href|src)=["']([^"']+)["']/gi)) {
    const reference=match[1].trim();
    const lowerReference=reference.toLowerCase();
    if (!reference || ["http:","https:","//","#","mailto:","tel:","data:","javascript:"].some(prefix=>lowerReference.startsWith(prefix))) continue;
    const relative=decodeURIComponent(reference.split(/[?#]/,1)[0]);
    if (!relative) continue;
    let target=resolve(dirname(page),relative);
    if (relative.endsWith("/")) target=join(target,"index.html");
    assert(existsSync(target), `Broken local link or asset in ${page}: ${reference}`);
  }
}

console.log("Admin regression checks passed.");
