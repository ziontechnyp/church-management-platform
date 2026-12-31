/**
 * Zion Church Management Platform — Google Sheets storage bridge
 * Deploy as a Google Apps Script Web App. Cloudflare Worker calls doPost()
 * with a private shared secret stored only in Script Properties and Worker secrets.
 */
const DEFAULT_SPREADSHEET_ID = "1d8aS8q_PKKGdwpqUVxRF95avsP6YjK_79BHV9KHDnJc";
const VALID_ATTENDANCE = new Set(["PRESENT", "ABSENT", "LATE", "EARLY_OUT", "HALF_DAY", "ON_LEAVE"]);
const TABLES = {
  Members: { fields:["id","church_id","member_code","name","email","phone","gender","date_of_birth","address","city","status","joined_at","created_at","updated_at"], required:["id","church_id","name"] },
  Attendance_Sessions: { fields:["id","church_id","title","session_date","service_name","created_by","created_at"], required:["id","church_id","title","session_date"] },
  Attendance_Records: { fields:["id","session_id","member_id","status","reason","marked_by","created_at"], required:["id","session_id","member_id","status"] },
  Songs: { fields:["id","church_id","title","language","lyrics","audio_url","video_url","status","created_at"], required:["id","title"] },
  Quotes: { fields:["id","church_id","quote_text","author","language","status","created_by","created_at","updated_at"], required:["id","quote_text"] },
  Events: { fields:["id","church_id","title","description","start_at","end_at","venue","status","created_by","created_at"], required:["id","church_id","title"] }
};

function initializeScriptProperties() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty("SPREADSHEET_ID")) props.setProperty("SPREADSHEET_ID", DEFAULT_SPREADSHEET_ID);
  let secret = props.getProperty("WORKER_SECRET");
  if (!secret) {
    secret = Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
    props.setProperty("WORKER_SECRET", secret);
  }
  Logger.log("SPREADSHEET_ID is configured.");
  Logger.log("Copy this WORKER_SECRET into the Cloudflare Worker secret SHEETS_API_SECRET:");
  Logger.log(secret);
  Logger.log("Do not share this value or commit it to GitHub.");
}

function doPost(e) {
  let lock = null;
  try {
    const body = JSON.parse(e && e.postData && e.postData.contents || "{}");
    const expected = PropertiesService.getScriptProperties().getProperty("WORKER_SECRET") || "";
    if (!expected || !constantTimeEqual_(String(body.secret || ""), expected)) return json_({ok:false,error:"Unauthorized"});
    const action = String(body.action || "");
    if (["create","update","saveAttendance","moveMember"].indexOf(action) !== -1) {
      lock = LockService.getScriptLock();
      lock.waitLock(25000);
    }
    let result;
    switch (action) {
      case "list": result = list_(body); break;
      case "get": result = {item:getById_(body.table, body.id)}; break;
      case "getMany": result = {items:getMany_(body.table, body.ids || [])}; break;
      case "create": result = {item:create_(body.table, body.record || {})}; break;
      case "update": result = {item:update_(body.table, body.id, body.record || {})}; break;
      case "count": result = {count:listRows_(body.table).length}; break;
      case "attendanceSessions": result = attendanceSessions_(body.church_id); break;
      case "attendanceDetails": result = attendanceDetails_(body.session_id); break;
      case "saveAttendance": result = saveAttendance_(body.session_id, body.records || []); break;
      case "moveMember": result = {item:updateMemberChurch_(body.id, body.to_church_id)}; break;
      default: throw new Error("Unsupported storage operation.");
    }
    return json_(Object.assign({ok:true}, result || {}));
  } catch (err) {
    return json_({ok:false,error:safeError_(err)});
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}

function list_(body) {
  const table = assertTable_(body.table);
  let items = listRows_(table);
  const filters = body.filters || {};
  Object.keys(filters).forEach(function(key) {
    const value = String(filters[key] == null ? "" : filters[key]);
    items = items.filter(function(row) { return String(row[key] == null ? "" : row[key]) === value; });
  });
  const q = String(body.q || "").trim().toLocaleLowerCase();
  if (q) {
    const searchFields = table === "Members" ? ["name","member_code","email","phone"]
      : table === "Songs" ? ["title","language","lyrics"]
      : table === "Quotes" ? ["quote_text","author","language"]
      : table === "Events" ? ["title","description","venue"] : ["title","service_name"];
    items = items.filter(function(row) {
      return searchFields.some(function(key) { return String(row[key] == null ? "" : row[key]).toLocaleLowerCase().indexOf(q) !== -1; });
    });
  }
  const sortBy = String(body.sort_by || "");
  if (sortBy && TABLES[table].fields.indexOf(sortBy) !== -1) {
    const direction = String(body.direction || "asc").toLowerCase() === "desc" ? -1 : 1;
    items.sort(function(a,b) {
      return String(a[sortBy] == null ? "" : a[sortBy]).localeCompare(String(b[sortBy] == null ? "" : b[sortBy]), undefined, {numeric:true,sensitivity:"base"}) * direction;
    });
  }
  const limit = Math.max(1, Math.min(1000, Number(body.limit) || 500));
  return {items:items.slice(0,limit),total:items.length};
}

function attendanceSessions_(churchId) {
  if (!churchId) throw new Error("Choose a church.");
  const sessions = listRows_("Attendance_Sessions").filter(function(x) { return String(x.church_id) === String(churchId); });
  const counts = {};
  listRows_("Attendance_Records").forEach(function(x) { counts[x.session_id] = (counts[x.session_id] || 0) + 1; });
  sessions.forEach(function(x) { x.marked_count = counts[x.id] || 0; });
  sessions.sort(function(a,b) { return String(b.session_date).localeCompare(String(a.session_date)) || String(b.created_at).localeCompare(String(a.created_at)); });
  return {sessions:sessions.slice(0,300)};
}

function attendanceDetails_(sessionId) {
  const session = getById_("Attendance_Sessions", sessionId);
  if (!session) throw new Error("Session not found.");
  const members = listRows_("Members").filter(function(x) {
    return String(x.church_id) === String(session.church_id) && String(x.status || "ACTIVE").toUpperCase() === "ACTIVE";
  });
  const records = listRows_("Attendance_Records").filter(function(x) { return String(x.session_id) === String(session.id); });
  const byMember = {};
  records.forEach(function(x) { byMember[x.member_id] = x; });
  members.sort(function(a,b) { return String(a.name || "").localeCompare(String(b.name || ""), undefined, {sensitivity:"base"}); });
  return {session:session,members:members.map(function(m) {
    const r = byMember[m.id] || {};
    return {member_id:m.id,member_code:m.member_code || "",name:m.name || "",phone:m.phone || "",status:r.status || "",reason:r.reason || ""};
  })};
}

function saveAttendance_(sessionId, inputRecords) {
  const session = getById_("Attendance_Sessions", sessionId);
  if (!session) throw new Error("Session not found.");
  if (!Array.isArray(inputRecords) || !inputRecords.length || inputRecords.length > 1000) throw new Error("Provide between 1 and 1000 attendance records.");
  const activeIds = new Set(listRows_("Members").filter(function(m) {
    return String(m.church_id) === String(session.church_id) && String(m.status || "ACTIVE").toUpperCase() === "ACTIVE";
  }).map(function(m) { return String(m.id); }));
  const sheet = sheet_("Attendance_Records"), headers = headers_(sheet,"Attendance_Records"), idx = indexMap_(headers);
  const rows = sheet.getLastRow() > 1 ? sheet.getRange(2,1,sheet.getLastRow()-1,headers.length).getValues() : [];
  const byKey = {};
  rows.forEach(function(row,i) { byKey[String(row[idx.session_id])+"|"+String(row[idx.member_id])] = i; });
  const now = new Date().toISOString(), appended = [];
  let saved = 0;
  inputRecords.forEach(function(input) {
    const memberId = String(input.member_id || ""), status = String(input.status || "").toUpperCase();
    if (!activeIds.has(memberId) || !VALID_ATTENDANCE.has(status)) return;
    const key = String(sessionId)+"|"+memberId;
    const record = {id:uid_(),session_id:String(sessionId),member_id:memberId,status:status,reason:clean_(input.reason,300),marked_by:clean_(input.marked_by,100),created_at:now};
    if (Object.prototype.hasOwnProperty.call(byKey,key)) {
      const i = byKey[key];
      if (i < rows.length) {
        const old = rowObject_(headers,rows[i]);
        record.id = old.id || record.id; record.created_at = old.created_at || now;
        rows[i] = rowArray_(headers,Object.assign({},old,record));
      } else {
        const appendIndex = i - rows.length, old = rowObject_(headers,appended[appendIndex]);
        record.id = old.id || record.id; record.created_at = old.created_at || now;
        appended[appendIndex] = rowArray_(headers,Object.assign({},old,record));
      }
    } else {
      appended.push(rowArray_(headers,record));
      byKey[key] = rows.length + appended.length - 1;
    }
    saved++;
  });
  if (rows.length) sheet.getRange(2,1,rows.length,headers.length).setValues(rows);
  if (appended.length) sheet.getRange(sheet.getLastRow()+1,1,appended.length,headers.length).setValues(appended);
  return {saved:saved};
}

function create_(tableName,input) {
  const table = assertTable_(tableName), spec = TABLES[table], record = allowedRecord_(table,input), now = new Date().toISOString();
  if (!record.id) record.id = uid_();
  if (spec.fields.indexOf("created_at") !== -1 && !record.created_at) record.created_at = now;
  if (spec.fields.indexOf("updated_at") !== -1 && !record.updated_at) record.updated_at = now;
  if (spec.fields.indexOf("status") !== -1 && !record.status) record.status = "DRAFT";
  spec.required.forEach(function(field) {
    if (record[field] === undefined || record[field] === null || String(record[field]).trim() === "") throw new Error("Missing required field: " + field);
  });
  if (table === "Members") {
    const others = listRows_(table);
    if (record.member_code && others.some(function(x) { return String(x.church_id)===String(record.church_id) && String(x.member_code||"").toLowerCase()===String(record.member_code).toLowerCase(); })) throw new Error("Member code already exists in this church.");
    ["email","phone"].forEach(function(field) {
      const value = String(record[field]||"").trim().toLowerCase();
      if (value && others.some(function(x) { return String(x.church_id)===String(record.church_id) && String(x[field]||"").trim().toLowerCase()===value; })) throw new Error("Member " + field + " already exists in this church.");
    });
  }
  const sheet = sheet_(table), headers = headers_(sheet,table);
  sheet.appendRow(rowArray_(headers,record));
  return record;
}

function update_(tableName,id,patch) {
  const table = assertTable_(tableName);
  if (!id) throw new Error("Record ID is required.");
  const sheet = sheet_(table), headers = headers_(sheet,table), idx = indexMap_(headers);
  const rowNumber = findRowById_(sheet,idx,String(id));
  if (!rowNumber) throw new Error("Record not found.");
  const current = rowObject_(headers,sheet.getRange(rowNumber,1,1,headers.length).getValues()[0]);
  const changed = allowedRecord_(table,patch), next = Object.assign({},current,changed);
  if (table === "Members" && String(next.name || "").trim().length < 2) throw new Error("Member name is required.");
  if (table === "Members" && changed.church_id && changed.church_id !== current.church_id && patch.__approved_transfer !== true) throw new Error("Member church changes require an approved transfer.");
  if (table === "Members") {
    const others = listRows_(table).filter(function(x) { return String(x.id)!==String(id); });
    if (next.member_code && others.some(function(x) { return String(x.church_id)===String(next.church_id) && String(x.member_code||"").toLowerCase()===String(next.member_code).toLowerCase(); })) throw new Error("Member code already exists in this church.");
    ["email","phone"].forEach(function(field) {
      const value = String(next[field]||"").trim().toLowerCase();
      if (value && others.some(function(x) { return String(x.church_id)===String(next.church_id) && String(x[field]||"").trim().toLowerCase()===value; })) throw new Error("Member " + field + " already exists in this church.");
    });
  }
  if (TABLES[table].fields.indexOf("updated_at") !== -1) next.updated_at = new Date().toISOString();
  sheet.getRange(rowNumber,1,1,headers.length).setValues([rowArray_(headers,next)]);
  return next;
}

function updateMemberChurch_(id,toChurchId) {
  if (!id || !toChurchId) throw new Error("Member and destination church are required.");
  const sheet = sheet_("Members"), headers = headers_(sheet,"Members"), idx = indexMap_(headers), row = findRowById_(sheet,idx,String(id));
  if (!row) throw new Error("Member not found.");
  const current = rowObject_(headers,sheet.getRange(row,1,1,headers.length).getValues()[0]);
  return update_("Members",id,{church_id:String(toChurchId),__approved_transfer:true});
}

function getById_(tableName,id) {
  const table = assertTable_(tableName);
  if (!id) throw new Error("Record ID is required.");
  const sheet = sheet_(table), headers = headers_(sheet,table), rowNumber = findRowById_(sheet,indexMap_(headers),String(id));
  return rowNumber ? rowObject_(headers,sheet.getRange(rowNumber,1,1,headers.length).getValues()[0]) : null;
}

function getMany_(tableName, ids) {
  const table = assertTable_(tableName);
  if (!Array.isArray(ids) || ids.length > 1000) throw new Error("Provide no more than 1000 IDs.");
  const wanted = new Set(ids.map(function(x) { return String(x); }));
  return listRows_(table).filter(function(row) { return wanted.has(String(row.id)); });
}

function listRows_(tableName) {
  const table = assertTable_(tableName), sheet = sheet_(table), headers = headers_(sheet,table), lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  return sheet.getRange(2,1,lastRow-1,headers.length).getValues().map(function(row) { return rowObject_(headers,row); })
    .filter(function(row) { return String(row.id || "") !== ""; });
}

function allowedRecord_(table,input) {
  const spec = TABLES[assertTable_(table)], result = {};
  spec.fields.forEach(function(field) { if (Object.prototype.hasOwnProperty.call(input,field)) result[field] = input[field]; });
  return result;
}

function rowObject_(headers,row) {
  const out = {};
  headers.forEach(function(header,i) { const value = row[i]; out[header] = value instanceof Date ? value.toISOString() : value; });
  return out;
}
function rowArray_(headers,record) {
  return headers.map(function(header) {
    const value = record[header];
    if (value === undefined || value === null) return "";
    if (typeof value === "string" && /^[=+\-@]/.test(value)) return "'" + value;
    return value;
  });
}
function findRowById_(sheet,idx,id) {
  if (idx.id === undefined || sheet.getLastRow() < 2) return 0;
  const found = sheet.getRange(2,idx.id+1,sheet.getLastRow()-1,1).createTextFinder(id).matchEntireCell(true).findNext();
  return found ? found.getRow() : 0;
}
function headers_(sheet,table) {
  if (sheet.getLastRow() < 1) throw new Error("The " + table + " tab has no header row.");
  const headers = sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0].map(function(x) { return String(x).trim(); });
  TABLES[table].fields.forEach(function(field) { if (headers.indexOf(field) === -1) throw new Error("Missing " + field + " header in " + table + "."); });
  return headers;
}
function indexMap_(headers) { const idx = {}; headers.forEach(function(h,i) { idx[h] = i; }); return idx; }
function sheet_(table) {
  const id = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID") || DEFAULT_SPREADSHEET_ID;
  const sheet = SpreadsheetApp.openById(id).getSheetByName(assertTable_(table));
  if (!sheet) throw new Error("Storage tab not found: " + table);
  return sheet;
}
function assertTable_(table) { if (!Object.prototype.hasOwnProperty.call(TABLES,table)) throw new Error("Unknown data table."); return table; }
function clean_(value,maxLength) { return typeof value === "string" ? value.trim().slice(0,maxLength) : ""; }
function uid_() { return Utilities.getUuid(); }
function constantTimeEqual_(a,b) {
  if (a.length !== b.length) return false;
  let result = 0; for (let i=0;i<a.length;i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}
function safeError_(err) { return String(err && err.message || err || "Storage request failed.").slice(0,300); }
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
