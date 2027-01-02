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
const userApp = read("docs/user/index.html");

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
  /let contentNotifyRoute=/g,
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

// Regression: Admin login must rate-limit failed attempts using the existing auth attempt ledger.
assert(worker.includes('if(p==="/api/login"&&req.method==="POST")') &&
  worker.includes("Too many sign-in attempts. Please try again later.") &&
  worker.includes("succeeded=0 AND created_at>=strftime"),
  "Admin sign-in must throttle repeated failed attempts");

// Regression: finance event picker and finance list must use the configured Sheets store.
assert(worker.includes('table:"Events",filters:allChurches?{}:{church_id:churchId}'),
  "Finance event picker must read events from Google Sheets for one church and all churches");
assert(worker.includes('const titles=new Map((eventData.items||[]).map(x=>[String(x.id),x.title||""]))'),
  "Finance records must hydrate event titles from Google Sheets");

// Regression: every published-content section has an audience-aware notification endpoint.
assert(worker.includes("let contentNotifyRoute=p.match") && worker.includes("async function getNotificationContent"),
  "Published content must be resolvable before sending its notification");
assert(worker.includes("NOTIFY_CONTENT") && worker.includes("target_item_id:recordId"),
  "Content notification must be logged and deep-link to the published item");
assert(worker.includes("audience_scope='OTHERS'"),
  "Others-only notifications must not be sent to church devices");
assert(worker.includes('if(scope==="ALL"||scope==="OTHERS")') &&
  worker.includes('scope==="CHURCH"?"CHURCH":"ALL"'),
  "Generic notification sends must preserve the Others audience instead of converting it to All users");
assert(worker.includes('"quizzes","audiobooks","videos","verses","groups"'),
  "Notification destinations must include all supported content screens");
assert(modules.includes("notify.textContent='Notify users'") && modules.includes("'/api/modules/'+current+'/'+encodeURIComponent(item.id)+'/notify'"),
  "Every published content row must expose its Notify users action");
assert(quiz.includes('id="notifyExisting"') && quiz.includes("'/api/modules/quizzes/'+encodeURIComponent(quiz.id)+'/notify'"),
  "The dedicated quiz builder must also expose Notify users for a selected published quiz");
assert(userApp.includes('data-tab="verses"') && userApp.includes('data-tab="groups"'),
  "The user app must include Daily verse and Groups notification destinations");

// Regression: prayer requests must remain visible and readable to Main Admin.
assert(modules.includes("Read full request") && modules.includes("requester_email") &&
  modules.includes("preferred_contact") && modules.includes("awaiting review"),
  "Admin prayer request list must show full requests, contact preferences and pending count");
assert(worker.includes("WHERE church_id=? OR church_id=? ORDER BY created_at DESC LIMIT 200"),
  "Main Admin church filter must include independent-user prayer requests");

// Regression: finance must reject invalid values and show independent general and event balances.
assert(worker.includes("function financeValidation(entry)") &&
  worker.includes("Number.isSafeInteger(amount)||amount<=0"),
  "Finance API must reject zero, negative and unsafe amounts");
assert(worker.includes('const dateParts=date.split("-")') && worker.includes('parsed.toISOString().slice(0,10)!==date'),
  "Finance API must reject malformed and impossible calendar dates");
assert(worker.includes("general_income_minor") && worker.includes("general_expense_minor") &&
  worker.includes("general_balance_minor"),
  "Finance API must return general ledger totals in addition to event totals");
assert(worker.includes("Event expenses can be entered only after the event has ended.") &&
  worker.includes("Event expenses can be changed only after the event has ended."),
  "Finance API must protect both expense creation and edits until event end");
assert(modules.includes("All church transactions") && modules.includes("General / unlinked transactions") &&
  modules.includes("rupees<=0"),
  "Finance Admin screen must display overall/general totals and require positive amounts");
assert(worker.includes('if(allChurches&&u.role!=="MAIN_ADMIN")') &&
  worker.includes('allChurches?await env.DB.prepare(totalsSql).first()'),
  "All-church finance summaries must be Main Admin-only and aggregate the entire ledger");
assert(modules.includes("api('/api/finance/events?church_id=*')") &&
  modules.includes("Select a specific church before recording a transaction."),
  "All-church finance view must show summary only and require one church to add transactions");
assert(1000000-999900===100,
  "Example: ₹10,000 received minus ₹9,999 spent must leave ₹1");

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
