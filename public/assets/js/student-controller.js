(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const STORE_KEY = "eduverse.studentManagement.v1";
  const EVENT_KEY = "eduverse.academicEvents.v1";
  const stages = ["inquiry","counseling","registration","payment","admission","enrollment"];
  const stageNames = {inquiry:"Inquiry",counseling:"Counseling",registration:"Registration",payment:"Payment",admission:"Admission",enrollment:"Enrollment"};
  const stageCopy = {
    inquiry:["Confirmed Inquiries","New applicant inquiries awaiting review"],
    counseling:["Counseling Assignments","Applicants assigned for counseling review"],
    registration:["Approved Registrations","Applicants approved for registration"],
    payment:["Payment Records","Fee schedules and payment confirmations"],
    admission:["Confirmed Admissions","Applicants with verified payment"],
    enrollment:["Confirmed Enrollments","Students confirmed after admission"]
  };
  const todayISO = new Date().toISOString().slice(0,10);
  const planningStart = "2026-12-07", planningEnd = "2027-12-31";
  const money = n => "₨" + Number(n || 0).toLocaleString("en-PK");
  const escapeHTML = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const makeId = () => "app-" + Date.now().toString(36) + Math.random().toString(36).slice(2,7);
  const sample = [{
    id:"sample-ayesha",name:"Ayesha Khan",application:"APP-2026-0041",email:"ayesha.khan@example.com",phone:"+92 300 1234567",
    campus:"Main Campus",domain:"Science & Technology",track:"Undergraduate",department:"Computer Science",
    session:"Spring 2027",date:"2026-12-07",stage:"inquiry",status:"active",registrationFee:5000,tuitionFee:45000,
    paid:0,feeGenerated:false,counselor:"",counselingApproved:false,registrationApproved:false,admissionConfirmed:false,enrollmentComplete:false,
    certificateRequired:false,examEligible:false,notes:"Interested in BS Computer Science."
  }];
  let applicants = load(STORE_KEY, sample);
  let events = load(EVENT_KEY, defaultEvents());
  let activeStage = "inquiry";
  let selectedApplicant = applicants[0]?.id || null;
  let calendarDate = new Date(2026,11,1);
  let actionHandler = null;

  function load(key,fallback){try{const raw=localStorage.getItem(key);return raw?JSON.parse(raw):fallback}catch{return fallback}}
  function save(){localStorage.setItem(STORE_KEY,JSON.stringify(applicants));localStorage.setItem(EVENT_KEY,JSON.stringify(events))}
  function defaultEvents(){
    return [
      {id:"e1",title:"Spring 2027 applications open",date:"2027-01-05",category:"admission",description:"Spring intake application window opens."},
      {id:"e2",title:"Spring 2027 counseling week",date:"2027-01-18",category:"counseling",description:"Counseling appointments for eligible applicants."},
      {id:"e3",title:"Spring 2027 fee deadline",date:"2027-02-05",category:"fee",description:"Last date for scheduled Spring intake fees."},
      {id:"e4",title:"Spring semester begins",date:"2027-02-15",category:"academic",description:"Planned start of Spring semester."},
      {id:"e5",title:"Summer 2027 applications open",date:"2027-05-10",category:"admission",description:"Summer intake application window opens."},
      {id:"e6",title:"Summer semester begins",date:"2027-06-15",category:"academic",description:"Planned start of Summer semester."},
      {id:"e7",title:"Fall 2027 applications open",date:"2027-08-01",category:"admission",description:"Fall intake application window opens."},
      {id:"e8",title:"Fall 2027 counseling period",date:"2027-08-20",category:"counseling",description:"Counseling and applicant guidance."},
      {id:"e9",title:"Fall 2027 fee deadline",date:"2027-09-15",category:"fee",description:"Planned Fall intake fee deadline."},
      {id:"e10",title:"Fall semester begins",date:"2027-09-20",category:"academic",description:"Planned start of Fall semester."},
      {id:"e11",title:"Year-end academic review",date:"2027-12-15",category:"academic",description:"Review academic progress and prepare next intake."}
    ];
  }
  function toast(message,error=false){const el=document.createElement("div");el.className="toast"+(error?" error":"");el.textContent=message;$("toastRegion").append(el);setTimeout(()=>el.remove(),3200)}
  function dateLabel(value){if(!value)return "—";return new Date(value+"T00:00:00").toLocaleDateString("en-PK",{day:"numeric",month:"short",year:"numeric"})}
  function initials(name){return String(name||"?").trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()}
  function currentApplicant(){return applicants.find(a=>a.id===selectedApplicant)||applicants[0]||null}
  function getStageStatus(a){
    if(a.status==="rejected")return "Rejected";
    if(a.status==="on-hold")return "On hold";
    return ({inquiry:"New Inquiry",counseling:a.counselingApproved?"Counseling Approved":"Awaiting Counseling",registration:a.registrationApproved?"Registration Approved":"Ready for Registration",payment:a.paid>=a.registrationFee+a.tuitionFee?"Payment Received":a.feeGenerated?"Fee Generated":"Fee Unpaid",admission:a.admissionConfirmed?"Admission Confirmed":"Payment Verified",enrollment:a.enrollmentComplete?"Enrollment Complete":"Awaiting Enrollment"})[a.stage];
  }
  function applicantMatches(a){
    const q=$("studentSearch").value.trim().toLowerCase();
    return (!q||[a.name,a.application,a.email,a.phone].some(v=>String(v||"").toLowerCase().includes(q)))
      &&(!$("campusFilter").value||a.campus===$("campusFilter").value)
      &&(!$("domainFilter").value||a.domain===$("domainFilter").value)
      &&(!$("trackFilter").value||a.track===$("trackFilter").value)
      &&(!$("departmentFilter").value||a.department===$("departmentFilter").value)
      &&(!$("statusFilter").value||( $("statusFilter").value==="active" ? a.status==="active" : $("statusFilter").value==="completed" ? a.stage==="enrollment"&&a.enrollmentComplete : a.status===$("statusFilter").value));
  }
  function render(){
    $("todayLabel").textContent=new Date().toLocaleDateString("en-PK",{weekday:"short",day:"numeric",month:"short",year:"numeric"});
    $("routeLabel").textContent=stageNames[activeStage];
    $("statTotal").textContent=applicants.length;
    $("statProgress").textContent=applicants.filter(a=>a.status==="active"&&!(a.stage==="enrollment"&&a.enrollmentComplete)).length;
    $("statEnrolled").textContent=applicants.filter(a=>a.stage==="enrollment"&&a.enrollmentComplete).length;
    $("statPaid").textContent=money(applicants.reduce((s,a)=>s+(+a.paid||0),0));
    stages.forEach(s=>{$("count-"+s).textContent=applicants.filter(a=>a.stage===s&&a.status!=="rejected").length});
    renderPipeline();renderReports();
  }
  function renderPipeline(){
    const filtered=applicants.filter(a=>a.stage===activeStage&&a.status!=="rejected"&&applicantMatches(a));
    $("stageHeading").textContent=stageCopy[activeStage][0];$("stageDescription").textContent=stageCopy[activeStage][1];
    $("visibleCount").textContent=filtered.length+" record"+(filtered.length===1?"":"s");
    $("applicantGrid").innerHTML=filtered.map(cardHTML).join("");
    $("emptyState").hidden=filtered.length!==0;
    const a=currentApplicant();
    $("pipelineApplicant").textContent=a?`${a.name} · ${a.application}`:"No applicant selected";
    $("pipelineStatus").textContent=a?stageNames[a.stage]:"All Stages";
    document.querySelectorAll("[data-step]").forEach(el=>{const idx=stages.indexOf(el.dataset.step),cur=a?stages.indexOf(a.stage):-1;el.classList.toggle("active",idx===cur);el.classList.toggle("complete",idx<cur)});
    document.querySelectorAll("[data-stage-tab]").forEach(el=>{const on=el.dataset.stageTab===activeStage;el.classList.toggle("active",on);el.setAttribute("aria-selected",String(on))});
  }
  function cardHTML(a){
    const status=getStageStatus(a),pill=a.status==="rejected"?"danger":a.status==="on-hold"?"neutral":a.stage==="enrollment"&&a.enrollmentComplete?"success":a.paid>0?"success":"";
    let actions="";
    if(a.status==="on-hold")actions=`<button class="workflow-button" data-action="resume" data-id="${a.id}">Resume</button>`;
    else if(a.stage==="inquiry")actions=`<button class="workflow-button" data-action="assign-counseling" data-id="${a.id}">Assign Counseling</button><button class="workflow-button secondary-action" data-action="direct-registration" data-id="${a.id}">Direct Registration</button>`;
    else if(a.stage==="counseling")actions=`<button class="workflow-button" data-action="approve-registration" data-id="${a.id}">Approve & Register</button>`;
    else if(a.stage==="registration")actions=`<button class="workflow-button" data-action="approve-registration" data-id="${a.id}">Approve Registration</button><button class="workflow-button secondary-action" data-action="schedule-payment" data-id="${a.id}">Schedule Payment</button>`;
    else if(a.stage==="payment")actions=`<button class="workflow-button" data-action="generate-fee" data-id="${a.id}">Generate Fee</button><button class="workflow-button secondary-action" data-action="receive-fee" data-id="${a.id}">Receive Payment</button>`;
    else if(a.stage==="admission")actions=`<button class="workflow-button" data-action="confirm-admission" data-id="${a.id}">Confirm Admission</button>`;
    else actions=`<button class="workflow-button" data-action="complete-enrollment" data-id="${a.id}" ${a.enrollmentComplete?"disabled":""}>${a.enrollmentComplete?"Enrolled":"Complete Enrollment"}</button><button class="workflow-button secondary-action" data-action="allow-exam" data-id="${a.id}" ${!a.enrollmentComplete||a.examEligible?"disabled":""}>${a.examEligible?"Exam Eligible":"Allow for Exams"}</button>`;
    return `<article class="entity-card" data-id="${a.id}"><div class="entity-icon">${escapeHTML(initials(a.name))}</div><div><h3>${escapeHTML(a.name)}</h3><p>${escapeHTML(a.application)} · ${escapeHTML(a.department)} · ${escapeHTML(a.campus)} · ${escapeHTML(a.track)} · ${escapeHTML(a.session)}</p><p>${escapeHTML(a.email||"No email")} · ${escapeHTML(a.phone||"No phone")}</p></div><div class="card-actions"><span class="status-pill ${pill}">${escapeHTML(status)}</span>${actions}<button class="mini-button" data-action="view" data-id="${a.id}">View</button><button class="mini-button" data-action="edit" data-id="${a.id}">Edit</button><button class="mini-button" data-action="hold" data-id="${a.id}">${a.status==="on-hold"?"On hold":"⋯"}</button></div></article>`;
  }
  function openRecord(a=null){
    $("recordForm").reset();$("recordId").value=a?.id||"";
    $("recordDialogTitle").textContent=a?"Edit Applicant":"New Inquiry";
    $("fullName").value=a?.name||"";$("email").value=a?.email||"";$("phone").value=a?.phone||"";
    $("campus").value=a?.campus||"Main Campus";$("domain").value=a?.domain||"Science & Technology";$("track").value=a?.track||"Undergraduate";$("department").value=a?.department||"Computer Science";
    $("session").value=a?.session||"Spring 2027";$("applicationDate").value=a?.date||todayISO;
    $("registrationFee").value=a?.registrationFee??5000;$("tuitionFee").value=a?.tuitionFee??45000;$("notes").value=a?.notes||"";
    $("recordDialog").showModal();
  }
  function openAction(a,title,description,fields,handler,buttonText="Confirm"){
    $("actionTitle").textContent=title;$("actionFields").innerHTML=`<p class="action-description">${escapeHTML(description)}</p>`+fields;
    actionHandler=handler;$("actionSubmit").textContent=buttonText;$("actionDialog").showModal();
  }
  function handleAction(action,id){
    const a=applicants.find(x=>x.id===id);if(!a)return;
    if(action==="view"){selectedApplicant=a.id;toast(`${a.name} · ${a.application} · ${stageNames[a.stage]}`);renderPipeline();return}
    if(action==="edit"){openRecord(a);return}
    if(action==="hold"){if(a.status==="on-hold"){toast("Applicant is already on hold.");return}openAction(a,"Put applicant on hold",`Pause ${a.name}'s workflow?`, `<label class="action-field">Reason<textarea id="actionReason" rows="3" placeholder="Reason for hold"></textarea></label>`,()=>{a.status="on-hold";a.holdReason=$("actionReason").value;save();render();toast("Applicant placed on hold.")},"Put on hold");return}
    if(action==="resume"){a.status="active";save();render();toast("Applicant workflow resumed.");return}
    if(action==="assign-counseling"){
      openAction(a,"Assign to Counseling",`Assign ${a.name} to a counselor.`, `<label class="action-field">Counselor name<input id="actionCounselor" required placeholder="e.g. Dr. Ali Hassan"></label><label class="action-field">Appointment date<input id="actionDate" type="date" min="${planningStart}" max="${planningEnd}"></label><label class="action-field">Counseling notes<textarea id="actionNotes" rows="2"></textarea></label>`,()=>{a.counselor=$("actionCounselor").value.trim();a.counselingDate=$("actionDate").value;a.counselingNotes=$("actionNotes").value;a.stage="counseling";a.status="active";save();activeStage="counseling";render();toast("Applicant assigned to counseling.")},"Assign counselor");return;
    }
    if(action==="direct-registration"||action==="approve-registration"){
      const direct=action==="direct-registration";
      openAction(a,direct?"Send directly to Registration":"Approve Registration",direct?"Bypass counseling and move this inquiry to registration?":"Confirm counseling review and approve registration.",`<label class="action-field">Verification notes<textarea id="actionNotes" rows="3" placeholder="Documents checked, eligibility notes..."></textarea></label>`,()=>{a.registrationApproved=true;a.registrationNotes=$("actionNotes").value;a.stage="registration";a.status="active";save();activeStage="registration";render();toast("Registration stage approved.")},"Approve registration");return;
    }
    if(action==="schedule-payment"){
      a.stage="payment";a.status="active";a.feeGenerated=false;save();activeStage="payment";render();toast("Applicant moved to payment.");return;
    }
    if(action==="generate-fee"){
      const total=(+a.registrationFee||0)+(+a.tuitionFee||0);
      openAction(a,"Generate Fee Voucher",`Generate a fee schedule for ${a.name}. Total payable: ${money(total)}.`,`<label class="action-field">Due date<input id="actionDue" type="date" min="${planningStart}" max="${planningEnd}" required></label><label class="action-field">Voucher reference<input id="actionVoucher" value="FEE-${a.application.replace(/[^0-9]/g,"")}"></label>`,()=>{a.feeGenerated=true;a.feeDue=$("actionDue").value;a.voucher=$("actionVoucher").value;save();render();toast("Fee schedule generated.")},"Generate voucher");return;
    }
    if(action==="receive-fee"){
      const total=(+a.registrationFee||0)+(+a.tuitionFee||0),remaining=Math.max(0,total-(+a.paid||0));
      openAction(a,"Receive Payment",`Record a payment for ${a.name}. Remaining balance: ${money(remaining)}.`,`<label class="action-field">Amount received (PKR)<input id="actionAmount" type="number" min="1" max="${remaining||total}" value="${remaining||total}" required></label><label class="action-field">Payment date<input id="actionPayDate" type="date" value="${todayISO}" required></label><label class="action-field">Payment reference<input id="actionPayRef" placeholder="Bank / receipt reference"></label>`,()=>{const amount=+$("actionAmount").value;if(amount<=0||amount>remaining){toast("Enter an amount within the outstanding balance.",true);return false}a.paid=(+a.paid||0)+amount;a.payments=a.payments||[];a.payments.push({amount,date:$("actionPayDate").value,reference:$("actionPayRef").value});if(a.paid>=total){a.paid=total;a.stage="admission";a.status="active";activeStage="admission"}save();render();toast("Payment recorded successfully.")},"Record payment");return;
    }
    if(action==="confirm-admission"){
      if(a.paid<(+a.registrationFee||0)+(+a.tuitionFee||0)){toast("Full payment must be received before admission.",true);return}
      openAction(a,"Confirm Admission",`Confirm admission for ${a.name}.`,`<label class="action-field"><span><input id="actionCertificate" type="checkbox" style="width:auto"> Certificate / professional certification required</span></label><label class="action-field">Admission number<input id="actionAdmission" value="ADM-${a.application.replace(/[^0-9]/g,"")}"></label>`,()=>{a.certificateRequired=$("actionCertificate").checked;a.admissionNumber=$("actionAdmission").value;a.admissionConfirmed=true;a.stage="enrollment";a.status="active";save();activeStage="enrollment";render();toast("Admission confirmed. Applicant moved to enrollment.")},"Confirm admission");return;
    }
    if(action==="complete-enrollment"){
      if(!a.admissionConfirmed){toast("Admission must be confirmed first.",true);return}
      openAction(a,"Complete Enrollment",`Finalize enrollment for ${a.name}.`,`<label class="action-field">Student ID<input id="actionStudentId" value="EV-${new Date().getFullYear()}-${String(applicants.indexOf(a)+1).padStart(4,"0")}"></label><label class="action-field">Semester<select id="actionSemester"><option>Semester 1</option><option>Semester 2</option><option>Semester 3</option><option>Semester 4</option><option>Semester 5</option><option>Semester 6</option><option>Semester 7</option><option>Semester 8</option></select></label><label class="action-field">Class / section<input id="actionClass" placeholder="e.g. BSCS-A"></label>`,()=>{a.studentId=$("actionStudentId").value;a.semester=$("actionSemester").value;a.classSection=$("actionClass").value;a.enrollmentComplete=true;a.stage="enrollment";save();render();toast("Enrollment completed.")},"Complete enrollment");return;
    }
    if(action==="allow-exam"){
      if(!a.enrollmentComplete){toast("Complete enrollment before granting exam eligibility.",true);return}
      a.examEligible=true;save();render();toast("Exam eligibility enabled.");return;
    }
  }

  document.querySelectorAll("[data-stage-tab]").forEach(el=>el.addEventListener("click",()=>{activeStage=el.dataset.stageTab;renderPipeline()}));
  document.querySelectorAll("[data-view]").forEach(el=>el.addEventListener("click",()=>switchView(el.dataset.view)));
  function switchView(view){
    ["pipeline","calendar","reports","settings"].forEach(v=>{const el=$(v+"View");el.hidden=v!==view;el.classList.toggle("active",v===view)});
    document.querySelectorAll("[data-view]").forEach(el=>el.classList.toggle("active",el.dataset.view===view));
    $("filters").hidden=view!=="pipeline";$("routeLabel").textContent=({pipeline:"Admissions",calendar:"Academic Calendar",reports:"Reports",settings:"Setup & Lists"})[view];
    if(view==="calendar")renderCalendar();if(view==="reports")renderReports();
  }
  ["studentSearch","campusFilter","domainFilter","trackFilter","departmentFilter","statusFilter"].forEach(id=>$(id).addEventListener("input",renderPipeline));
  $("addItem").addEventListener("click",()=>openRecord());$("emptyAdd").addEventListener("click",()=>openRecord());
  $("applicantGrid").addEventListener("click",e=>{const b=e.target.closest("[data-action]");if(b)handleAction(b.dataset.action,b.dataset.id)});
  $("recordForm").addEventListener("submit",e=>{
    e.preventDefault();const id=$("recordId").value;const existing=applicants.find(a=>a.id===id);
    const data={name:$("fullName").value.trim(),email:$("email").value.trim(),phone:$("phone").value.trim(),campus:$("campus").value,domain:$("domain").value,track:$("track").value,department:$("department").value,session:$("session").value,date:$("applicationDate").value,registrationFee:+$("registrationFee").value,tuitionFee:+$("tuitionFee").value,notes:$("notes").value};
    if(existing)Object.assign(existing,data);else{const next=Math.max(0,...applicants.map(a=>+(a.application.match(/(\d+)$/)||[])[1]||0))+1;const a={...data,id:makeId(),application:`APP-${new Date().getFullYear()}-${String(next).padStart(4,"0")}`,stage:"inquiry",status:"active",paid:0,feeGenerated:false,counselingApproved:false,registrationApproved:false,admissionConfirmed:false,enrollmentComplete:false,examEligible:false,payments:[]};applicants.unshift(a);selectedApplicant=a.id;activeStage="inquiry"}
    save();$("recordDialog").close();render();toast(existing?"Applicant updated.":"New inquiry created.");
  });
  $("actionForm").addEventListener("submit",e=>{e.preventDefault();if(actionHandler){const result=actionHandler();if(result===false)return}actionHandler=null;$("actionDialog").close()});
  document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>$(b.dataset.close).close()));
  $("addEvent").addEventListener("click",()=>openEvent());
  function openEvent(ev=null){$("eventForm").reset();$("eventId").value=ev?.id||"";$("eventDialogTitle").textContent=ev?"Edit Calendar Event":"Add Calendar Event";$("eventTitle").value=ev?.title||"";$("eventCategory").value=ev?.category||"admission";$("eventDate").value=ev?.date||planningStart;$("eventDescription").value=ev?.description||"";$("eventDialog").showModal()}
  $("eventForm").addEventListener("submit",e=>{e.preventDefault();const id=$("eventId").value;const obj={id:id||makeId(),title:$("eventTitle").value.trim(),category:$("eventCategory").value,date:$("eventDate").value,description:$("eventDescription").value};if(obj.date<planningStart||obj.date>planningEnd){toast("Choose a date between 7 Dec 2026 and 31 Dec 2027.",true);return}const i=events.findIndex(x=>x.id===id);if(i>=0)events[i]=obj;else events.push(obj);save();$("eventDialog").close();renderCalendar();renderReports();toast("Calendar event saved.")});
  $("prevMonth").addEventListener("click",()=>moveMonth(-1));$("nextMonth").addEventListener("click",()=>moveMonth(1));$("todayMonth").addEventListener("click",()=>{calendarDate=new Date(2026,11,1);renderCalendar()});
  function moveMonth(n){const d=new Date(calendarDate.getFullYear(),calendarDate.getMonth()+n,1);if(d<new Date(2026,11,1)||d>new Date(2027,11,1)){toast("Calendar planning is available through December 2027.");return}calendarDate=d;renderCalendar()}
  function renderCalendar(){
    const y=calendarDate.getFullYear(),m=calendarDate.getMonth(),first=new Date(y,m,1),start=new Date(y,m,1-first.getDay()),days=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
    $("calendarMonth").textContent=calendarDate.toLocaleDateString("en-PK",{month:"long",year:"numeric"});
    let html=days.map(d=>`<div class="calendar-day-name">${d}</div>`).join("");
    for(let i=0;i<42;i++){const d=new Date(start);d.setDate(start.getDate()+i);const iso=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;const dayEvents=events.filter(ev=>ev.date===iso);html+=`<div class="calendar-cell ${d.getMonth()!==m?"muted":""} ${iso===todayISO?"today":""}"><span class="day-number">${d.getDate()}</span>${dayEvents.slice(0,3).map(ev=>`<button class="calendar-event ${ev.category}" data-event="${ev.id}" title="${escapeHTML(ev.title)}">${escapeHTML(ev.title)}</button>`).join("")}${dayEvents.length>3?`<small>+${dayEvents.length-3} more</small>`:""}</div>`}
    $("calendarGrid").innerHTML=html;
    $("upcomingEvents").innerHTML=events.filter(e=>e.date>=todayISO).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,8).map(e=>`<div class="event-row"><div class="event-date"><strong>${new Date(e.date+"T00:00:00").getDate()}</strong>${new Date(e.date+"T00:00:00").toLocaleDateString("en-PK",{month:"short"})}</div><div class="event-info"><strong>${escapeHTML(e.title)}</strong><small>${dateLabel(e.date)} · ${escapeHTML(e.category)} ${e.description?"· "+escapeHTML(e.description):""}</small></div><button class="mini-button" data-edit-event="${e.id}">Edit</button><button class="mini-button" data-delete-event="${e.id}">Delete</button></div>`).join("")||'<p class="notice">No upcoming events are scheduled.</p>';
  }
  $("calendarGrid").addEventListener("click",e=>{const b=e.target.closest("[data-event]");if(b){const ev=events.find(x=>x.id===b.dataset.event);if(ev)openEvent(ev)}});
  $("upcomingEvents").addEventListener("click",e=>{const edit=e.target.closest("[data-edit-event]"),del=e.target.closest("[data-delete-event]");if(edit){const ev=events.find(x=>x.id===edit.dataset.editEvent);if(ev)openEvent(ev)}if(del){events=events.filter(x=>x.id!==del.dataset.deleteEvent);save();renderCalendar();renderReports();toast("Event deleted.")}});
  function renderReports(){
    const enrolled=applicants.filter(a=>a.enrollmentComplete).length,total=applicants.length;
    $("conversionRate").textContent=(total?Math.round(enrolled/total*100):0)+"%";
    $("pendingPayments").textContent=money(applicants.reduce((s,a)=>s+Math.max(0,(+a.registrationFee||0)+(+a.tuitionFee||0)-(+a.paid||0)),0));
    $("eventCount").textContent=events.filter(e=>e.date>=todayISO).length;
    $("stageReport").innerHTML=stages.map(s=>{const n=applicants.filter(a=>a.stage===s).length;return `<tr><td>${stageNames[s]}</td><td>${n}</td><td>${total?Math.round(n/total*100):0}%</td></tr>`}).join("");
  }
  $("exportCsv").addEventListener("click",()=>{
    const cols=["application","name","email","phone","campus","domain","track","department","session","date","stage","status","registrationFee","tuitionFee","paid","studentId","admissionNumber"];
    const csv=[cols.join(","),...applicants.map(a=>cols.map(k=>`"${String(a[k]??"").replace(/"/g,'""')}"`).join(","))].join("\r\n");
    download("eduverse-applicants.csv",csv,"text/csv;charset=utf-8");toast("Applicant CSV exported.");
  });
  function download(name,content,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url)}
  $("printReport").addEventListener("click",()=>window.print());
  $("resetDemo").addEventListener("click",()=>{if(!confirm("Reset all local applicant and calendar data to the starter demo? This cannot be undone."))return;applicants=sample.map(x=>({...x}));events=defaultEvents();selectedApplicant=applicants[0].id;activeStage="inquiry";save();render();renderCalendar();toast("Demo data restored.")});
  render();renderCalendar();
})();