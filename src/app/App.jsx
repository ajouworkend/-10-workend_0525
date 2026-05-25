"use client";
import React, { useState, useRef, useEffect, useCallback, useMemo, useReducer } from "react";
import { createClient } from "@supabase/supabase-js";

// ─── SUPABASE (싱글톤 — 다중 인스턴스 방지) ─────────────────
if (!globalThis.__workendSupabase) {
  globalThis.__workendSupabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}
const supabase = globalThis.__workendSupabase;

// ─── ERROR BOUNDARY ──────────────────────────────────────
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, info) {
    console.error("[Workend ErrorBoundary]", error, info.componentStack);
  }
  render() {
    if (this.state.hasError) {
      const err = this.state.error;
      return (
        <div style={{ minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center", background:"#f8f8f8", fontFamily:"'Pretendard','Apple SD Gothic Neo',sans-serif", padding:24 }}>
          <div style={{ maxWidth:480, textAlign:"center" }}>
            <div style={{ fontSize:48, marginBottom:16 }}>⚠️</div>
            <h2 style={{ fontSize:20, fontWeight:700, color:"#1a1a1a", marginBottom:8 }}>예기치 않은 오류가 발생했습니다</h2>
            <p style={{ color:"#666", fontSize:14, marginBottom:20, lineHeight:1.6 }}>
              화면을 새로고침하면 대부분 해결됩니다.
              {err?.message && <><br/><code style={{ fontSize:11, background:"#f0f0f0", padding:"2px 6px", borderRadius:4, color:"#d00" }}>{err.message}</code></>}
            </p>
            <div style={{ display:"flex", gap:10, justifyContent:"center" }}>
              <button onClick={()=>window.location.reload()}
                style={{ padding:"10px 24px", background:"#534AB7", border:"none", borderRadius:8, color:"#fff", fontSize:14, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
                새로고침
              </button>
              <button onClick={()=>this.setState({ hasError:false, error:null })}
                style={{ padding:"10px 20px", background:"transparent", border:"1px solid #ccc", borderRadius:8, color:"#666", fontSize:14, cursor:"pointer", fontFamily:"inherit" }}>
                다시 시도
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ─── UI 헬퍼 함수 (삼항연산자 중복 제거) ──────────────────────────────
// 완료율 색상
const pctColor = (pct, T) =>
  pct >= 80 ? T.success : pct >= 40 ? T.warn : T.danger;

// 완료율 레이블
const pctLabel = (pct) =>
  pct >= 80 ? "우수" : pct >= 40 ? "보통" : "미흡";

// 완료율 배경색 (15% 불투명도)
const pctBg = (pct, T) =>
  pct >= 80 ? `${T.success}15` : pct >= 40 ? `${T.warn}15` : `${T.danger}15`;

// 점수 색상 (maxScore 대비 비율)
const scoreColor = (score, maxScore, T) =>
  score / maxScore >= 0.8 ? T.success : score / maxScore >= 0.5 ? T.warn : T.danger;

// 상태 레이블
const statusLabel = (status) =>
  status === "done" ? "완료" : status === "doing" ? "진행중" : "미진행";

// 상태 색상
const statusColor = (status) =>
  status === "done" ? "#10b981" : status === "doing" ? "#f59e0b" : "#94a3b8";

// 날짜 포맷 (YYYY-MM-DD → M/D)
const fmtDate = (d) => {
  if (!d) return "";
  const [, m, day] = d.split("-");
  return `${parseInt(m)}/${parseInt(day)}`;
};

// D-day 텍스트
const dday = (deadline) => {
  if (!deadline) return null;
  const diff = Math.ceil((new Date(deadline) - new Date()) / 86400000);
  if (diff > 0)  return `D-${diff}`;
  if (diff === 0) return "D-day";
  return `D+${Math.abs(diff)}`;
};

// 파일 아이콘
const fileEmoji = (name, type) => {
  if (type?.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg)$/i.test(name)) return "🖼️";
  if (type?.includes("pdf") || /\.pdf$/i.test(name)) return "📄";
  if (/\.(xlsx|xls)$/i.test(name)) return "📊";
  if (/\.(doc|docx)$/i.test(name)) return "📝";
  if (/\.(zip|rar|7z)$/i.test(name)) return "🗜️";
  return "📎";
};

// ─── JSDoc 타입 정의 (TypeScript 전환 전 타입 안전성 확보) ─────────────
/**
 * @typedef {{ id:string, username:string, name:string, pw_hash:string,
 *             account_type:"student"|"professor", student_id?:string }} Account
 * @typedef {{ id:string, name:string, accountId?:string,
 *             memberRoles?:{ lead?:object, support1?:object, support2?:object }
 *           }} Member
 * @typedef {{ id:string, title:string, status:"todo"|"doing"|"done",
 *             memberId:string, memberName:string, weight:"핵심"|"주요"|"보조"|"단순",
 *             deadline:string, startDate:string, note:string, files:FileAttachment[],
 *             comments:Comment[], reworkCount:number, citations:string[] }} Task
 * @typedef {{ id:string, name:string, icon:string, color:string, tasks:Task[] }} Procedure
 * @typedef {{ id:string, name:string, topic:string, startDate:string, endDate:string,
 *             members:Member[], procedures:Procedure[], inviteCode:string,
 *             shareToken?:string, advisorAccountId?:string }} Project
 * @typedef {{ id:string, name:string, size:number, type:string,
 *             url:string, path?:string, uploadedAt:string,
 *             storageType:"supabase"|"inline" }} FileAttachment
 * @typedef {{ id:string, author:string, text:string, adopted?:boolean,
 *             createdAt:string, replies?:Comment[] }} Comment
 * @typedef {{ success:string, warn:string, danger:string, accent:string,
 *             accentSub:string, text:string, textSub:string, textMuted:string,
 *             surface:string, surfaceHover:string, border:string,
 *             border2:string, bg:string }} Theme
 */

// ─── i18n ────────────────────────────────────────────────
const LANG_KEY = "workend_lang";
const TRANSLATIONS = {
  ko: {
    login:"로그인", signup:"회원가입", logout:"로그아웃",
    id:"아이디", password:"비밀번호", name:"이름", studentId:"학번",
    studentIdPlaceholder:"예: 20211234 (선택)",
    profileTitle:"내 정보", profileSub:"계정 정보를 확인하고 수정할 수 있습니다.",
    displayName:"표시 이름", save:"저장", saving:"저장 중...",
    myProjects:"프로젝트 목록", myTasks:"내 전체 작업",
    newProject:"새 프로젝트", join:"참여하기",
    accountType:"계정 유형", student:"학생", professor:"교수",
    welcome:"환영합니다", signupComplete:"가입 완료!",
    idCheck:"중복 확인", idAvailable:"사용 가능", idTaken:"이미 사용 중",
    inviteMember:"팀원 추가", invitePlaceholder:"팀원 이름 또는 학번 입력 후 Enter",
    searchResult:"검색 결과", noResult:"검색 결과 없음",
    settings:"설정", contribution:"기여도",
    dark:"다크 모드", light:"라이트 모드",
    langToggle:"English",
  },
  en: {
    login:"Sign in", signup:"Sign up", logout:"Sign out",
    id:"Username", password:"Password", name:"Name", studentId:"Student ID",
    studentIdPlaceholder:"e.g. 20211234 (optional)",
    profileTitle:"My Profile", profileSub:"View and update your account information.",
    displayName:"Display name", save:"Save", saving:"Saving...",
    myProjects:"Projects", myTasks:"My Tasks",
    newProject:"New Project", join:"Join",
    accountType:"Account type", student:"Student", professor:"Professor",
    welcome:"Welcome", signupComplete:"Account created!",
    idCheck:"Check", idAvailable:"Available", idTaken:"Already taken",
    inviteMember:"Add member", invitePlaceholder:"Enter name or student ID, press Enter",
    searchResult:"Search results", noResult:"No results",
    settings:"Settings", contribution:"Contribution",
    dark:"Dark mode", light:"Light mode",
    langToggle:"한국어",
  },
};

;

// ─── 공통 스타일 상수 (인라인 중복 제거) ───────────────────────────────
const SS = {
  flex:         { display:"flex" },
  flexCenter:   { display:"flex", alignItems:"center" },
  flexCol:      { display:"flex", flexDirection:"column" },
  flexBetween:  { display:"flex", alignItems:"center", justifyContent:"space-between" },
  flexWrap:     { display:"flex", flexWrap:"wrap" },
  t9:  { fontSize:9 },  t10: { fontSize:10 }, t11: { fontSize:11 },
  t12: { fontSize:12 }, t13: { fontSize:13 }, t14: { fontSize:14 },
  w700: { fontWeight:700 }, w800: { fontWeight:800 },
  truncate:  { overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" },

  pill:      { borderRadius:100 },
  r8: { borderRadius:8 }, r10: { borderRadius:10 }, r14: { borderRadius:14 },
  btnReset: { background:"none", border:"none", cursor:"pointer", padding:0, fontFamily:"inherit" },
  // 동적 헬퍼 (T 필요)
  card:   (T) => ({ background:T.surface, border:`1px solid ${T.border}`, borderRadius:14 }),
  surface:(T) => ({ background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8 }),
  avatar: (color, size=28) => ({ width:size, height:size, borderRadius:"50%", background:color, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", fontSize:Math.round(size*0.38), fontWeight:700, flexShrink:0 }),
  badge:  (bg, color) => ({ fontSize:10, padding:"2px 7px", borderRadius:100, background:bg, color, fontWeight:700 }),
  label:  (T) => ({ display:"block", color:T.textMuted, fontSize:10, fontWeight:700, marginBottom:4, textTransform:"uppercase", letterSpacing:.5 }),
  pill_badge: (bg, color) => ({ fontSize:10, padding:"1px 7px", borderRadius:100, background:bg, color, fontWeight:700, display:"inline-block" }),
};

// ─── SUPABASE 서비스 함수 ─────────────────────────────────────
async function sbCheckUsernameExists(username) {
  const { data } = await supabase
    .from("accounts").select("id").eq("username", username.trim()).maybeSingle();
  return !!data;
}
async function sbGetAccountByUsername(username) {
  const { data, error } = await supabase
    .from("accounts").select("*").eq("username", username.trim()).maybeSingle();
  if (error) throw error;
  return data;
}
async function sbCreateAccount(username, displayName, pwHash, accountType = "student", studentId = "") {
  const row = { username: username.trim(), name: displayName.trim(), pw_hash: pwHash, account_type: accountType };
  if (studentId) row.student_id = studentId.trim();
  const { data, error } = await supabase
    .from("accounts")
    .insert(row)
    .select().single();
  if (error) {
    if (error.code === "42501" || error.message?.includes("row-level security"))
      throw new Error("계정 생성 권한이 없습니다. Supabase RLS 정책을 확인해주세요.");
    if (error.code === "23505") throw new Error("이미 사용 중인 아이디입니다.");
    throw new Error(error.message || "계정 생성 중 오류가 발생했습니다.");
  }
  if (!data) throw new Error("계정 생성 후 데이터를 받지 못했습니다.");
  return data;
}
async function sbGetOrCreateUserForAccount(account) {
  const { data: byAcc } = await supabase
    .from("users").select("*").eq("account_id", account.id).maybeSingle();
  if (byAcc) return byAcc;
  const displayName = account.name || account.username;
  const { data: byName } = await supabase
    .from("users").select("*").eq("name", displayName).is("account_id", null).maybeSingle();
  if (byName) {
    await supabase.from("users").update({ account_id: account.id }).eq("id", byName.id);
    return { ...byName, account_id: account.id };
  }
  const { data: created, error } = await supabase
    .from("users").insert({ name: displayName, account_id: account.id }).select().single();
  if (error) throw error;
  return created;
}
async function sbCreateMemberByName(name) {
  // 기존 사용자 먼저 검색 (중복 방지)
  const { data: existing } = await supabase
    .from("users").select("*").eq("name", name).is("account_id", null).maybeSingle();
  if (existing) return existing;
  const { data: created, error } = await supabase
    .from("users").insert({ name }).select().single();
  if (error) throw error;
  return created;
}
async function sbGetMyProjects(accountId) {
  const { data: memberRows, error: mErr } = await supabase
    .from("project_members").select("project_id").eq("account_id", accountId);
  if (mErr) throw mErr;
  if (!memberRows || memberRows.length === 0) return [];
  const projectIds = memberRows.map(r => r.project_id);
  const { data: projects, error: pErr } = await supabase
    .from("projects")
    .select(`
      id, name, topic, start_date, end_date, owner_account_id, invite_code, created_at, flow_graph, gantt_edit_perm, meeting_slots, share_token, advisor_account_id,
      procedures (
        id, name, icon, color, order_index,
        tasks ( id, procedure_id, title, member_id, status, note, files, deadline, comments, start_date, start_time, deadline_time, locked, helpers )
      ),
      project_members (
        id, user_id, account_id, role,
        users ( id, name, account_id )
      )
    `)
    .in("id", projectIds);
  if (pErr) throw pErr;
  const { data: allRoles, error: rErr } = await supabase
    .from("member_roles").select("*").in("project_id", projectIds);
  if (rErr) throw rErr;
  return (projects || []).map(p => dbProjectToApp(p, allRoles || []));
}
function dbProjectToApp(p, allRoles = []) {
  const projectRoles = allRoles.filter(r => r.project_id === p.id);
  const members = (p.project_members || []).map(pm => {
    const userRoles = projectRoles.filter(r => r.user_id === pm.user_id);
    const lead = userRoles.find(r => r.role_type === "main");
    const sup1 = userRoles.find(r => r.role_type === "sub1");
    const sup2 = userRoles.find(r => r.role_type === "sub2");
    return {
      id: pm.user_id, accountId: pm.account_id || null,
      name: pm.users?.name || "", role: pm.role,
      memberRoles: {
        lead: lead ? { name: lead.role_name, icon: lead.role_icon, color: lead.role_color } : null,
        support1: sup1 ? { name: sup1.role_name, icon: sup1.role_icon, color: sup1.role_color } : null,
        support2: sup2 ? { name: sup2.role_name, icon: sup2.role_icon, color: sup2.role_color } : null,
      },
    };
  });
  const procedures = (p.procedures || [])
    .sort((a, b) => a.order_index - b.order_index)
    .map(proc => ({
      id: proc.id, name: proc.name,
      icon: proc.icon || "📌", color: proc.color || "#6366f1",
      tasks: (proc.tasks || []).map(t => ({
        id: t.id, title: t.title,
        memberId: t.member_id || "",
        memberName: !t.member_id ? "미할당"
          : members.find(m => m.id === t.member_id)?.name || "미할당",
        status: t.status || "todo",
        note: t.note || "",
        files: t.files || [],
        deadline: t.deadline || "",
        startDate: t.start_date || "",
        startTime: t.start_time || "",
        deadlineTime: t.deadline_time || "",
        comments: t.comments || [],
        weight: t.weight || "보조",
        reworkCount: t.rework_count || 0,
        citations: t.citations || [],
        locked: t.locked || false,
        helpers: t.helpers || [],
      })),
    }));
  return {
    id: p.id, name: p.name, topic: p.topic || "",
    startDate: p.start_date || "", endDate: p.end_date || "",
    ownerAccountId: p.owner_account_id || null,
    inviteCode: p.invite_code || null,
    shareToken: p.share_token || null,
    advisorAccountId: p.advisor_account_id || p.meeting_slots?._profAdvisorId || null,
    profFolderId: p.meeting_slots?._profFolderId || null,
    flowGraph: p.flow_graph || null,
    ganttEditPerm: p.gantt_edit_perm || false,
    meetingSlots: p.meeting_slots || {},
    members, procedures, createdAt: p.created_at,
  };
}
function genInviteCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}
async function sbCreateProject({ name, topic, startDate, endDate, ownerAccountId, ownerUserId, members, procedures, advisorAccountId, meetingSlotsMeta }) {
  const validMembers = members.filter(m => m.id && m.id !== "self" && m.id.includes("-"));
  const inviteCode = genInviteCode();

  // 1) 프로젝트 생성 (advisor_account_id 컬럼 없는 경우 graceful fallback)
  const baseRow = { name, topic, start_date: startDate || null, end_date: endDate || null, owner_account_id: ownerAccountId, invite_code: inviteCode };
  // meeting_slots 메타데이터(과목명·교수ID·폴더ID)를 최초 INSERT에 포함 — 별도 UPDATE 불필요
  if (meetingSlotsMeta && Object.keys(meetingSlotsMeta).length > 0) baseRow.meeting_slots = meetingSlotsMeta;
  let proj;
  const rowWithAdvisor = advisorAccountId ? { ...baseRow, advisor_account_id: advisorAccountId } : baseRow;
  const { data: projData, error: pErr } = await supabase.from("projects").insert(rowWithAdvisor).select().single();
  if (pErr) {
    if (pErr.code === "42703" && advisorAccountId) {
      const { data: projData2, error: pErr2 } = await supabase.from("projects").insert(baseRow).select().single();
      if (pErr2) throw pErr2;
      proj = projData2;
    } else { throw pErr; }
  } else { proj = projData; }

  // 2) project_members 행 준비
  const memberRows = validMembers.map(m => ({
    project_id: proj.id, user_id: m.id,
    account_id: m.id === ownerUserId ? ownerAccountId : (m.account_id || null),
    role: m.id === ownerUserId ? "owner" : "member",
  }));
  if (!memberRows.find(r => r.user_id === ownerUserId))
    memberRows.push({ project_id: proj.id, user_id: ownerUserId, account_id: ownerAccountId, role: "owner" });

  // 3) member_roles 행 준비
  const roleRows = [];
  validMembers.forEach(m => {
    const mr = m.memberRoles || {};
    [["main", mr.lead], ["sub1", mr.support1], ["sub2", mr.support2]].forEach(([type, r]) => {
      if (r?.name) roleRows.push({
        project_id: proj.id, user_id: m.id,
        role_type: type, role_name: r.name,
        role_icon: r.icon || "⭐", role_color: r.color || "#6366f1",
      });
    });
  });

  // 4) project_members + member_roles 병렬 INSERT
  const insertPromises = [
    supabase.from("project_members").insert(memberRows).then(({ error }) => { if (error) throw error; }),
  ];
  if (roleRows.length) {
    insertPromises.push(
      supabase.from("member_roles").insert(roleRows).then(({ error }) => { if (error) throw error; })
    );
  }
  await Promise.all(insertPromises);

  // 5) 절차 + 작업 생성
  if (procedures?.length) {
    const procRows = procedures.map((p, i) => ({
      project_id: proj.id, name: p.name,
      icon: p.icon || "📌", color: p.color || "#6366f1", order_index: i,
    }));
    const { data: createdProcs, error: prErr } = await supabase.from("procedures").insert(procRows).select();
    if (prErr) throw prErr;

    // flowGraph 매핑 + tasks 준비를 병렬로
    const taskRows = [];
    createdProcs.forEach((proc, i) => {
      const src = procedures[i];
      const custom = src.customTasks || [];
      if (custom.length > 0) {
        custom.forEach(ct => {
          const memberId = ct.memberId && ct.memberId.includes("-") ? ct.memberId : null;
          taskRows.push({ project_id: proj.id, procedure_id: proc.id, title: ct.title, member_id: memberId, status: "todo", note: "", deadline: ct.deadline || null });
        });
      } else {
        validMembers.forEach(m => {
          taskRows.push({ project_id: proj.id, procedure_id: proc.id, title: `${proc.name} — ${m.name}`, member_id: m.id, status: "todo", note: "" });
        });
      }
    });

    // flow_graph 업데이트 + tasks INSERT 병렬
    const postProcPromises = [];
    const onboardFlowGraph = procedures._flowGraph || null;
    if (onboardFlowGraph && onboardFlowGraph.nodes?.length) {
      const procIdMap = {};
      procedures.forEach((p, i) => { if (createdProcs[i]) procIdMap[p.id] = createdProcs[i].id; });
      const mappedNodes = onboardFlowGraph.nodes.filter(n => procIdMap[n.procId]).map(n => ({ ...n, procId: procIdMap[n.procId] }));
      const mappedEdges = onboardFlowGraph.edges.filter(e => {
        const fn = onboardFlowGraph.nodes.find(n => n.id === e.from);
        const tn = onboardFlowGraph.nodes.find(n => n.id === e.to);
        return fn && tn && procIdMap[fn.procId] && procIdMap[tn.procId];
      });
      postProcPromises.push(
        supabase.from("projects").update({ flow_graph: { nodes: mappedNodes, edges: mappedEdges } }).eq("id", proj.id)
      );
    }
    if (taskRows.length) {
      postProcPromises.push(
        supabase.from("tasks").insert(taskRows).then(({ error }) => { if (error) throw error; })
      );
    }
    if (postProcPromises.length) await Promise.all(postProcPromises);
  }
  return proj;
}
async function sbUpdateProject(projectId, updates) {
  const dbUpdates = {};
  if (updates.name !== undefined) dbUpdates.name = updates.name;
  if (updates.topic !== undefined) dbUpdates.topic = updates.topic;
  if (updates.startDate !== undefined) dbUpdates.start_date = updates.startDate || null;
  if (updates.endDate !== undefined) dbUpdates.end_date = updates.endDate || null;
  if (updates.ganttEditPerm !== undefined) dbUpdates.gantt_edit_perm = updates.ganttEditPerm;
  if (updates.shareToken !== undefined) dbUpdates.share_token = updates.shareToken || null;
  if (updates.advisorAccountId !== undefined) {
    dbUpdates.advisor_account_id = updates.advisorAccountId || null;
  }
  const { error } = await supabase.from("projects").update(dbUpdates).eq("id", projectId);
  if (error) {
    // advisor_account_id 컬럼 없음(42703) — 해당 필드만 제외하고 재시도
    if (error.code === "42703") {
      const safe = { ...dbUpdates };
      if (safe.advisor_account_id !== undefined) delete safe.advisor_account_id;
      if (Object.keys(safe).length > 0) {
        const { error: e2 } = await supabase.from("projects").update(safe).eq("id", projectId);
        if (e2) throw e2;
      }
      return;
    }
    throw error;
  }
}
// 교수 공유 토큰으로 프로젝트 조회 (로그인 불필요)
async function sbGetProjectByShareToken(token) {
  const { data, error } = await supabase
    .from("projects")
    .select(`
      id, name, topic, start_date, end_date, owner_account_id, invite_code, created_at, flow_graph, gantt_edit_perm, meeting_slots, share_token, advisor_account_id,
      procedures (
        id, name, icon, color, order_index,
        tasks ( id, procedure_id, title, member_id, status, note, files, deadline, comments, start_date, start_time, deadline_time, locked, helpers )
      ),
      project_members (
        id, user_id, account_id, role,
        users ( id, name, account_id )
      )
    `)
    .eq("share_token", token.trim()).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("유효하지 않은 공유 링크입니다.");
  const { data: allRoles } = await supabase.from("member_roles").select("*").eq("project_id", data.id);
  return dbProjectToApp(data, allRoles || []);
}
async function sbDeleteProject(projectId) {
  const { data: members } = await supabase.from("project_members").select("user_id").eq("project_id", projectId);
  const memberIds = (members || []).map(m => m.user_id);
  await supabase.from("tasks").delete().eq("project_id", projectId);
  await supabase.from("procedures").delete().eq("project_id", projectId);
  await supabase.from("project_members").delete().eq("project_id", projectId);
  const { error } = await supabase.from("projects").delete().eq("id", projectId);
  if (error) throw error;
  if (memberIds.length > 0) {
    for (const userId of memberIds) {
      const { data: other } = await supabase.from("project_members").select("id").eq("user_id", userId).limit(1);
      if (!other || other.length === 0)
        await supabase.from("users").delete().eq("id", userId).is("account_id", null);
    }
  }
}
async function sbGetProjectByInviteCode(code) {
  const { data, error } = await supabase
    .from("projects")
    .select(`id, name, topic, invite_code, owner_account_id, project_members ( id, user_id, account_id, role, users(id, name) )`)
    .eq("invite_code", code.toUpperCase().trim()).maybeSingle();
  if (error) throw error;
  return data;
}
async function sbAcceptInvite(projectId, accountId, userId, role = "member") {
  const { data: existing } = await supabase.from("project_members").select("id")
    .eq("project_id", projectId).eq("account_id", accountId).maybeSingle();
  if (existing) return;
  const { data: byUser } = await supabase.from("project_members").select("id, account_id")
    .eq("project_id", projectId).eq("user_id", userId).maybeSingle();
  if (byUser) {
    if (!byUser.account_id) {
      await supabase.from("project_members").update({ account_id: accountId, role }).eq("id", byUser.id);
      await supabase.from("users").update({ account_id: accountId }).eq("id", userId);
    }
  } else {
    await supabase.from("project_members").insert({ project_id: projectId, user_id: userId, account_id: accountId, role });
  }
}
async function sbUpdateMeetingSlots(projectId, slots) {
  const { error } = await supabase.from("projects").update({ meeting_slots: slots }).eq("id", projectId);
  if (error) throw error;
}
async function sbRegenInviteCode(projectId) {
  const newCode = genInviteCode();
  const { error } = await supabase.from("projects").update({ invite_code: newCode }).eq("id", projectId);
  if (error) throw error;
  return newCode;
}
async function sbUpdateTask(taskId, changes) {
  const dbChanges = {};
  if (changes.status       !== undefined) dbChanges.status        = changes.status;
  if (changes.title        !== undefined) dbChanges.title         = changes.title;
  if (changes.note         !== undefined) dbChanges.note          = changes.note;
  if (changes.files        !== undefined) dbChanges.files         = changes.files;
  if (changes.memberId     !== undefined) dbChanges.member_id     = changes.memberId || null;
  if (changes.deadline     !== undefined) dbChanges.deadline      = changes.deadline || null;
  if (changes.startDate    !== undefined) dbChanges.start_date    = changes.startDate || null;
  if (changes.startTime    !== undefined) dbChanges.start_time    = changes.startTime || null;
  if (changes.deadlineTime !== undefined) dbChanges.deadline_time = changes.deadlineTime || null;
  if (changes.comments     !== undefined) dbChanges.comments      = changes.comments;
  if (changes.weight       !== undefined) dbChanges.weight        = changes.weight;
  if (changes.reworkCount  !== undefined) dbChanges.rework_count  = changes.reworkCount;
  if (changes.citations    !== undefined) dbChanges.citations     = changes.citations;
  if (changes.locked       !== undefined) dbChanges.locked        = changes.locked;
  if (changes.helpers      !== undefined) dbChanges.helpers       = changes.helpers;
  const { error } = await supabase.from("tasks").update(dbChanges).eq("id", taskId);
  if (error) throw error;
}
async function sbCreateTask({ projectId, procedureId, title, memberId, startDate, deadline }) {
  const { data, error } = await supabase.from("tasks")
    .insert({ project_id: projectId, procedure_id: procedureId, title, member_id: memberId || null, status: "todo", note: "", deadline: deadline || null, start_date: startDate || null, comments: [] })
    .select().single();
  if (error) throw error;
  return data;
}
async function sbDeleteTask(taskId) {
  const { error } = await supabase.from("tasks").delete().eq("id", taskId);
  if (error) throw error;
}
async function sbAddProcedure({ projectId, name, icon, color, orderIndex }) {
  const { data, error } = await supabase.from("procedures")
    .insert({ project_id: projectId, name, icon: icon || "📌", color: color || "#6366f1", order_index: orderIndex })
    .select().single();
  if (error) throw error;
  return data;
}
async function sbUpdateProcedure(procId, updates) {
  const { error } = await supabase.from("procedures").update(updates).eq("id", procId);
  if (error) throw error;
}
async function sbDeleteProcedure(procId) {
  const { error } = await supabase.from("procedures").delete().eq("id", procId);
  if (error) throw error;
}
async function sbUpdateProcedureOrders(procedures) {
  await Promise.all(procedures.map((p, i) => supabase.from("procedures").update({ order_index: i }).eq("id", p.id)));
}
async function sbUploadFile(taskId, file) {
  const MAX_INLINE = 10 * 1024 * 1024; // 10MB 이하 base64 인라인 저장

  // ── base64로 파일 읽기 (항상 수행 — Storage 폴백용)
  const toBase64 = (f) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload  = () => res(r.result); // data:mime;base64,xxx 형태
    r.onerror = rej;
    r.readAsDataURL(f);
  });

  // ── 1차 시도: Supabase Storage
  try {
    const ext      = file.name.includes(".") ? file.name.split(".").pop().toLowerCase() : "";
    const baseName = file.name.replace(/\.[^.]+$/, "");
    const safeName = baseName.replace(/[^a-zA-Z0-9\-_]/g, "_").replace(/_+/g, "_").slice(0, 60) || "file";
    const safeFileName = ext ? `${safeName}.${ext}` : safeName;
    const path = `${taskId}/${Date.now()}_${safeFileName}`;

    const { error: upErr } = await supabase.storage
      .from("task-files")
      .upload(path, file, { upsert: false, contentType: file.type || "application/octet-stream" });

    if (!upErr) {
      const { data: urlData } = supabase.storage.from("task-files").getPublicUrl(path);
      return {
        id: uid(), name: file.name, size: file.size,
        type: file.type || "application/octet-stream",
        url: urlData.publicUrl, path,
        uploadedAt: new Date().toLocaleString("ko-KR"),
        storageType: "supabase",
      };
    }
    // Storage 실패 → base64 폴백으로 진행 (에러 무시)
    if (process.env.NODE_ENV === "development") console.warn("[sbUploadFile] Storage 실패, base64 폴백:", upErr.message);
  } catch (storageErr) {
    if (process.env.NODE_ENV === "development") console.warn("[sbUploadFile] Storage 예외, base64 폴백:", storageErr.message);
  }

  // ── 2차 시도: base64 인라인 저장 (Storage 없이도 동작)
  if (file.size > MAX_INLINE) {
    throw new Error(`파일 크기가 너무 큽니다 (${(file.size/1024/1024).toFixed(1)}MB). Supabase Storage 버킷(task-files)을 설정하면 대용량 파일도 첨부할 수 있습니다.`);
  }
  const dataUrl = await toBase64(file);
  return {
    id: uid(), name: file.name, size: file.size,
    type: file.type || "application/octet-stream",
    url: dataUrl,  // base64 data URL — 브라우저에서 직접 열기 가능
    path: null,
    uploadedAt: new Date().toLocaleString("ko-KR"),
    storageType: "inline", // Storage 없이 DB에 직접 저장됨
  };
}

// 계정 정보 수정
async function sbUpdateAccount(accountId, updates) {
  const row = {};
  if (updates.name       !== undefined) row.name       = updates.name.trim();
  if (updates.studentId  !== undefined) row.student_id = updates.studentId.trim();
  if (updates.email      !== undefined) row.email      = updates.email.trim();
  if (updates.school     !== undefined) row.school     = updates.school.trim();
  if (updates.department !== undefined) row.department = updates.department.trim();
  const { error } = await supabase.from("accounts").update(row).eq("id", accountId);
  if (error) throw error;
}

// 이름 또는 학번으로 계정 검색 (팀원 초대용)
async function sbSearchAccounts(query) {
  if (!query.trim()) return [];
  const q = query.trim();
  // 학번(숫자) 또는 이름으로 검색
  const { data, error } = await supabase
    .from("accounts")
    .select("id, username, name, student_id, account_type, email, school, department")
    .or(`name.ilike.%${q}%,student_id.ilike.%${q}%,username.ilike.%${q}%`)
    .limit(8);
  if (error) return [];
  return data || [];
}

// ─── 교수 폴더 DB 함수 (professor_folders 테이블) ──────────────
// 테이블 구조: professor_folders(id, professor_account_id, name, created_at)
//             project_folder_assignments(id, project_id, folder_id)

async function sbGetProfFolders(professorAccountId) {
  try {
    const { data, error } = await supabase
      .from("professor_folders")
      .select("id, name, created_at")
      .eq("professor_account_id", professorAccountId)
      .order("created_at", { ascending: true });
    if (error) { if (error.code === "42P01" || error.message?.includes("professor_folders")) return []; throw error; }
    return data || [];
  } catch { return []; }
}

async function sbCreateProfFolder(professorAccountId, name) {
  const { data, error } = await supabase.from("professor_folders")
    .insert({ professor_account_id: professorAccountId, name }).select().single();
  if (error) throw error;
  return data;
}

async function sbRenameProfFolder(folderId, name) {
  const { error } = await supabase.from("professor_folders").update({ name }).eq("id", folderId);
  if (error) throw error;
}

async function sbDeleteProfFolder(folderId) {
  // assignments 먼저 삭제 (FK 제약)
  await supabase.from("project_folder_assignments").delete().eq("folder_id", folderId).then(() => {});
  const { error } = await supabase.from("professor_folders").delete().eq("id", folderId);
  if (error) {
    // 테이블 없으면 무시
    if (error.code === "42P01") return;
    throw error;
  }
}

async function sbAssignProjectToFolder(projectId, folderId) {
  await supabase.from("project_folder_assignments").delete().eq("project_id", projectId).catch(() => {});
  if (!folderId) return;
  const { error } = await supabase.from("project_folder_assignments")
    .insert({ project_id: projectId, folder_id: folderId });
  if (error) throw error;
}

async function sbGetFolderAssignments(professorAccountId) {
  try {
    const { data: folders } = await supabase.from("professor_folders")
      .select("id").eq("professor_account_id", professorAccountId);
    if (!folders?.length) return [];
    const folderIds = folders.map(f => f.id);
    const { data: assigns } = await supabase.from("project_folder_assignments")
      .select("project_id, folder_id").in("folder_id", folderIds);
    return assigns || [];
  } catch { return []; }
}

// 교수 계정 전용: 지도교수로 지정된 프로젝트 목록 조회
const ADVISOR_SELECT = `
  id, name, topic, start_date, end_date, owner_account_id, invite_code, created_at, flow_graph, gantt_edit_perm, meeting_slots, share_token, advisor_account_id,
  procedures (
    id, name, icon, color, order_index,
    tasks ( id, procedure_id, title, member_id, status, note, files, deadline, comments, start_date, start_time, deadline_time, weight, rework_count, citations )
  ),
  project_members (
    id, user_id, account_id, role,
    users ( id, name, account_id )
  )
`;
async function sbGetAdvisorProjects(accountId) {
  try {
    // ① advisor_account_id 컬럼으로 조회 시도
    const { data: byCol, error: colErr } = await supabase
      .from("projects").select(ADVISOR_SELECT)
      .eq("advisor_account_id", accountId)
      .order("created_at", { ascending: false });

    // ② meeting_slots._profAdvisorId 로도 조회 (컬럼 없거나 migration 전 데이터 포함)
    const { data: byJson } = await supabase
      .from("projects").select(ADVISOR_SELECT)
      .contains("meeting_slots", { _profAdvisorId: accountId })
      .order("created_at", { ascending: false });

    // 두 결과 합산 (중복 제거)
    const colList  = (!colErr && byCol) ? byCol : [];
    const jsonList = byJson || [];
    const seen = new Set(colList.map(p => p.id));
    const merged = [...colList, ...jsonList.filter(p => !seen.has(p.id))];

    if (!merged.length) return [];
    const projectIds = merged.map(p => p.id);
    const { data: allRoles } = await supabase.from("member_roles").select("*").in("project_id", projectIds);
    return merged.map(p => dbProjectToApp(p, allRoles || []));
  } catch {
    return [];
  }
}

// ─── PROJECT DRAFT (실시간 공동 온보딩) ──────────────────────────
async function sbCreateDraft(ownerAccountId, initialData = {}) {
  const code = genInviteCode();
  const { data, error } = await supabase
    .from("project_drafts")
    .insert({ invite_code: code, owner_account_id: ownerAccountId, data: initialData, participants: [] })
    .select().single();
  if (error) throw error;
  return data;
}
async function sbGetDraftByCode(code) {
  const { data, error } = await supabase
    .from("project_drafts")
    .select("*")
    .eq("invite_code", code.toUpperCase().trim())
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  // 이미 프로젝트 생성 완료된 초안이면 거부
  if (data.data?._finishedProjectId) throw new Error("이미 완료된 공동 작업 코드입니다. 다른 코드를 확인해주세요.");
  // 만료된 초안이면 거부
  if (data.expires_at && new Date(data.expires_at) < new Date()) throw new Error("만료된 공동 작업 코드입니다.");
  return data;
}
async function sbUpdateDraftData(draftId, newData) {
  const { error } = await supabase
    .from("project_drafts")
    .update({ data: newData })
    .eq("id", draftId);
  if (error) throw error;
}
async function sbJoinDraft(draftId, participant) {
  // 참가자 배열에 추가 (중복 방지)
  const { data: current } = await supabase
    .from("project_drafts").select("participants").eq("id", draftId).single();
  const parts = current?.participants || [];
  if (parts.find(p => p.accountId === participant.accountId)) return;
  const { error } = await supabase
    .from("project_drafts")
    .update({ participants: [...parts, participant] })
    .eq("id", draftId);
  if (error) throw error;
}
async function sbDeleteDraft(draftId) {
  await supabase.from("project_drafts").delete().eq("id", draftId);
}

// ─── MESSAGES (쪽지) ───────────────────────────────────────
async function sbSendMessage({ fromAccountId, fromName, toAccountId, toName, subject, body, team }) {
  const { data, error } = await supabase.from("messages").insert({
    from_account_id: fromAccountId,
    from_name: fromName,
    to_account_id: toAccountId,
    to_name: toName,
    subject: subject || "(제목 없음)",
    body: body || "",
    team: team || "",
    sent_at: new Date().toISOString(),
    read: false,
  }).select().single();
  if (error) throw error;
  return data;
}
async function sbGetMessages(accountId) {
  const { data, error } = await supabase.from("messages")
    .select("*")
    .or(`from_account_id.eq.${accountId},to_account_id.eq.${accountId}`)
    .order("sent_at", { ascending: false });
  if (error) throw error;
  return data || [];
}
async function sbMarkMessageRead(messageId) {
  await supabase.from("messages").update({ read: true }).eq("id", messageId);
}
async function sbDeleteMessage(messageId) {
  await supabase.from("messages").delete().eq("id", messageId);
}

// ─── AI 헬퍼 (Claude API 직접 호출 — /api/ai 대체) ──────────────
async function callClaude({ prompt, image, imageType, maxTokens = 1000 }) {
  // 반드시 Next.js API Route를 통해서만 호출 (브라우저→Anthropic 직접호출은 CORS 차단)
  const resp = await fetch("/api/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, image, imageType, maxTokens }),
  });
  if (!resp.ok) {
    const d = await resp.json().catch(() => ({}));
    throw new Error(d?.error || `AI API 오류 (${resp.status}) — /api/ai route를 확인하세요.`);
  }
  const d = await resp.json();
  if (d.error) throw new Error(d.error);
  return { text: d.text || "" };
}


// 수업 블록 색상 (에브리타임 스타일 — 파스텔)
const CLASS_COLORS = ["#e05c5c","#3b82f6","#16a34a","#d97706","#9333ea","#0891b2","#db2777","#7c3aed","#059669","#dc2626","#2563eb","#65a30d"];

// ── 에브리타임 이미지 전처리 (GPT-4o detail:high 최적화)
function preprocessTimetableImage(file) { return new Promise((resolve, reject) => {
  const img = new Image();
  const objectUrl = URL.createObjectURL(file);
  img.onload = () => {
    URL.revokeObjectURL(objectUrl);

    // GPT-4o detail:high 는 이미지를 512px 타일로 분할
    // 가로 768~1024px 이 최적 (1타일=저해상도, 2타일=정밀)
    const TARGET_W = 900;
    const scale = Math.min(TARGET_W / img.naturalWidth, 2.0); // 원본보다 2배까지만 확대
    const w = Math.round(img.naturalWidth  * scale);
    const h = Math.round(img.naturalHeight * scale);

    const canvas = document.createElement("canvas");
    canvas.width  = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");

    // 흰 배경 깔기 (투명 PNG 대비)
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    // 픽셀 처리: 대비 강화 + 채도 증가 (에브리타임 연한 파스텔 색 선명화)
    const id = ctx.getImageData(0, 0, w, h);
    const d  = id.data;
    const CONTRAST   = 1.4;  // 대비 40% 강화
    const SATURATION = 1.5;  // 채도 50% 증가 (색상 블록 구분)
    const BRIGHTNESS = 8;    // 살짝 밝게
    const factor = (259 * (CONTRAST * 255 + 255)) / (255 * (259 - CONTRAST * 255));

    for (let i = 0; i < d.length; i += 4) {
      // 대비 + 밝기
      let r = Math.min(255, Math.max(0, factor * (d[i]   + BRIGHTNESS - 128) + 128));
      let g = Math.min(255, Math.max(0, factor * (d[i+1] + BRIGHTNESS - 128) + 128));
      let b = Math.min(255, Math.max(0, factor * (d[i+2] + BRIGHTNESS - 128) + 128));
      // 채도 강화 (그레이 기준으로 이동)
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      r = Math.min(255, Math.max(0, gray + (r - gray) * SATURATION));
      g = Math.min(255, Math.max(0, gray + (g - gray) * SATURATION));
      b = Math.min(255, Math.max(0, gray + (b - gray) * SATURATION));
      d[i] = r; d[i+1] = g; d[i+2] = b;
    }
    ctx.putImageData(id, 0, 0);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.95);
    resolve({ base64: dataUrl.split(",")[1], imageType: "image/jpeg", w, h });
  };
  img.onerror = reject;
  img.src = objectUrl;
});
}

// ─── THEME ───────────────────────────────────────────────
const DARK = {
  bg: "#0c0c0f", surface: "#13131a", surfaceHover: "#1a1a24",
  border: "#1e1e2e", border2: "#28283a",
  text: "#e8e8f0", textSub: "#9898b8", textMuted: "#606080",
  accent: "#7c6af7", accentSub: "#a855f7",
  success: "#22d3a0", warn: "#fbbf24", danger: "#f87171",
  card: "#13131a", sidebarBg: "#0e0e14",
  glow: "rgba(124,106,247,0.15)",
};
const LIGHT = {
  bg: "#f0f0f8", surface: "#ffffff", surfaceHover: "#f7f7fc",
  border: "#e0e0f0", border2: "#d0d0e8",
  text: "#1a1a2e", textSub: "#5a5a7a", textMuted: "#a0a0c0",
  accent: "#7c6af7", accentSub: "#a855f7",
  success: "#059669", warn: "#d97706", danger: "#dc2626",
  card: "#ffffff", sidebarBg: "#f8f8fc",
  glow: "rgba(124,106,247,0.08)",
};

// ─── ICONS ───────────────────────────────────────────────
const SVG = ({ d, size = 16, style = {} }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={style}>
    <path d={d} />
  </svg>
);
const I = {
  plus:      "M12 5v14M5 12h14",
  trash:     "M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6",
  edit:      "M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z",
  check:     "M20 6L9 17l-5-5",
  chevR:     "M9 18l6-6-6-6",
  chevD:     "M6 9l6 6 6-6",
  sun:       "M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42M12 17a5 5 0 100-10 5 5 0 000 10z",
  moon:      "M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z",
  upload:    "M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12",
  paperclip: "M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48",
  x:         "M18 6L6 18M6 6l12 12",
  calendar:  "M3 4h18v18H3zM16 2v4M8 2v4M3 10h18",
  msg:       "M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z",
  filter:    "M22 3H2l8 9.46V19l4 2v-8.54L22 3z",
  zoomIn:    "M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.35-4.35M11 8v6M8 11h6",
  zoomOut:   "M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.35-4.35M8 11h6",
  user:      "M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z",
  link:      "M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71",
  bell:      "M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0",
  home:      "M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2zM9 22V12h6v10",
  layers:    "M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
  clock:     "M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2",
  settings:  "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z",
  chartBar:  "M18 20V10M12 20V4M6 20v-6",
  task:      "M9 11l3 3L22 4M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11",
};

// ─── CONSTANTS ───────────────────────────────────────────
const PROC_TEMPLATES = [
  { id: "topic",     name: "주제 선정",  icon: "💡", color: "#f59e0b" },
  { id: "research",  name: "자료 조사",  icon: "🔍", color: "#3b82f6" },
  { id: "plan",      name: "계획 수립",  icon: "📋", color: "#8b5cf6" },
  { id: "develop",   name: "개발/제작",  icon: "⚙️", color: "#10b981" },
  { id: "ppt",       name: "PPT 제작",  icon: "🖥️", color: "#f97316" },
  { id: "rehearsal", name: "발표 연습",  icon: "🎤", color: "#ec4899" },
  { id: "present",   name: "최종 발표",  icon: "🏆", color: "#ef4444" },
  { id: "review",    name: "결과 검토",  icon: "📊", color: "#6366f1" },
];
const BASE_ROLES = [
  { id: "ppt",      name: "PPT 제작",      icon: "🖥️", color: "#f97316" },
  { id: "present",  name: "발표",          icon: "🎤", color: "#ec4899" },
  { id: "research", name: "자료조사",      icon: "🔍", color: "#3b82f6" },
  { id: "dev",      name: "개발/부가가치", icon: "⚙️", color: "#10b981" },
];
const ST  = { todo: "미진행", doing: "진행중", done: "진행완료" };
const SC  = { todo: "#94a3b8", doing: "#f59e0b", done: "#10b981" };
const uid = () => Math.random().toString(36).slice(2, 9);
// 비밀번호 해시 — SHA-256 (Web Crypto API, 브라우저 내장)
// 신규 계정: "sha2:" 접두사 + 64자 hex  /  구계정: 숫자 문자열 (legacyHash)
const sha256 = async (str) => {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return "sha2:" + Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,"0")).join("");
};
const legacyHash = (str) => {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  return String(h);
};

// ─── APP ─────────────────────────────────────────────────
// 로컬스토리지 세션 키
const SESSION_KEY = "workend_session";

// ─── 유틸리티 헬퍼 ──────────────────────────────────────────────────────────
const safeLS = {
  get: (k, fallback = null) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
  set: (k, v) => { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch {} },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
  str: (k, fallback = '') => { try { return localStorage.getItem(k) || fallback; } catch { return fallback; } },
};

const LOGO_URL = "data:image/png;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCABhAGEDASIAAhEBAxEB/8QAGwABAQADAQEBAAAAAAAAAAAAAAgBBwkGBAX/xAA+EAABAwIEAgcFBQUJAAAAAAABAAIDBAUGBxESCCETFDFBUZGhFSJhcYIJFiNigRhyk6KyMjNCU1aSlcHT/8QAGwEBAAMBAAMAAAAAAAAAAAAAAAQFBgcBAgP/xAAtEQACAQMBBQgBBQAAAAAAAAAAAQIDBBEFBiExUcESJDJBYXGhsTOBkdHh8f/aAAwDAQACEQMRAD8AstERAEREAREQBERAEXz3GtpLdQzV1fUxU1NC0uklkdo1oWgsd54VNTfKamw0HQWunqWPmnc38Spa1wJAH+FhA+Z79OYVjp+lXOoSaorcuL8v9Il1e0rVZqP9ChUWGOa9jXscHNcNQR2ELKriWEREAREQBFMXGZnBmJlViWwMwtU0EdtudHISKikEh6aN/vEE/lfHyWirfxe5uCvpzWVlodTCVvTBtvbqWajdpz8NUB0SRYaQ5oc0ggjUEd6ygCw7XadoBOnIE6LKICZM+jmJUVXWMSUfVbKyXbTR0su+nB56Fx7S4jvcB8AOxanVD8WFy6Ox2W0NdznqH1DgD3MbtGv8Q+S1jklhSixfjN1uuTJH0UVJJNKGPLT3NboR3hzgf0XVtGvY09KVxUioxWd0eS3fuzF39u5XrpRbbeOPqUnlTchd8ubFW7tzjRsiefF0fuO9WlenXn8A4XhwhYjZqWsmqqZs75ITMBuY12h2kjkeep10HavQLmV5KnK4nKl4W3j2NfQUlSip8cbwiIox9QiIgJe+0bsXXcqrJfmR7pLZdhG52n9mOaNwJ/3MjH6qCF1F4s7H94OHjF9I2PfJT0XXmado6B7ZSR9LHD9Vy6QHXTKu6e28scLXjXU1tnpJ3c+90LSR5kpiLHeEcPXP2Zeb3BS1nRNlMJa5zgxxIBO0HTXafJeJ4Prn7V4cMITk6uhppaZ3w6KaSMejQpBxRmB96eJTFlX04fRV1Q6loyD7pZTjZG4fvNa4/Nyn6Zb0bm6hRrNqMnjdz8vkjXlWdKjKdNZaLsteZGCbncYLfQ3+CaqqHiOKMRvG5x7BqW6L1ihS21k1vuNNX0zts9NK2WM+DmkEeoVwWS4QXaz0dzpjrDVwMmZ8nNB/7VrtBokNMcHSbcZZ4817JELS9Rld9pTSTXImviduXXMxW0TXatoKOOMt8HO1efRzfJem4Tbdyvt3c3/Kpo3ebnD+hakzGuQu+O73cWu3slrZOjPiwHa3+UBUZw4W3qGV9LORo6uqJag+ewejB5rRax3LQ4UfN9ldX9FVYd41GVTll9EbIREXOTVhERAEREB8l7t8F3s1daqoa09bTyU8o/K9pafQrj3c6Oe3XKqt9U3ZPSzPhlb4Oa4gjzC7HrllxR2P7vcQOMreGbWSXF1Wwd2k4Ew0/iICgeHHH/3V4KMZ3QTBlXaayppqPnzEs8cQiOnf+JKT9JUeWqslt1zpq6H+8p5WyN59uh10X7dLiysp8tq/BTNRS1l1guL3A98ccjNp+e9p+kL9bILBxx7m/hzDL4jJS1FY2SsGnLq8fvy6+GrWka+JC9oycJKUeKPDSksM3UwuLGl8ckTiASyRpa5vwIPYfgqPyXxaIclLrJJL+PYo59oJ57S0vj8yS0fJa/4kbCLRmAa6GMMp7nC2Zug0Ae33XgeQP1LxFlv1Va7LerXCT0N1gjik0PYWSNcD5bh9S6vc0I6zYU5LzcX84l8ZMTSqPT7ma5ZX8dD8g8zqVbmC7d7IwjaLYW7XU1HFG8fmDRu9dVHuBbd7XxnZraW6tqK2Jj/3Nw3emqtlUW2tf8VFer6LqWWz9Pxz9kERFgzShERAEREAUBfaLWPqOcFqvbGaR3S0MDj4yxPc0/ymNX6py45MrMUZj4fw1UYPtHtS422rmZJE2aONwhlY0l2r3NBAdG0aa68/mgOeisf7N3Bu+pxJj2phOkbW2uieRy1OkkxHxAEQ1/MVpj9mXPH/AEHN/wAhS/8Aqr24c8DPy8ydsOG6qFsVxZB1i4AEE9YkO94JGoO3UM1HLRoQHwcSth9qYA9pxs1ntcolHj0btGvH9J+lS6rqulFBcrZVW6qbugqoXwyDxa4EH0Kl+XJHHjZXtZSUb2hxDXdaaNw8dFvtldWoUraVCvNRw8rLxuf9/Zmdasak6qqU4t5W/HoZ4bbb17M6CoLdW0NNLUHUctSNg9X+iqhamyBwBecIVN2rL7BDFNUMjjg6OQP90Fxd2fHb5LbKodpryF1fOVOWYpJJrhz+2WWkUJUbZKSw22wiIs+WgREQBERAEREAREQBERAEREAREQBERAEREAREQBERAEREAREQBERAEREB/9k=";

// 임시저장 목록 키 (여러 개 저장)
const DRAFTS_KEY  = "workend_drafts";

function loadDrafts(username = "") {
  try {
    const key = username ? `${DRAFTS_KEY}_${username}` : DRAFTS_KEY;
    const r = localStorage.getItem(key);
    return r ? JSON.parse(r) : [];
  } catch { return []; }
}
function saveDrafts(drafts, username = "") {
  try {
    const key = username ? `${DRAFTS_KEY}_${username}` : DRAFTS_KEY;
    localStorage.setItem(key, JSON.stringify(drafts));
  } catch {}
}

// ─── 전역 클릭 이펙트 스타일 주입 ────────────────────────────────────
const GLOBAL_STYLE = `
  @keyframes ripple {
    from { transform: scale(0); opacity: 0.5; }
    to   { transform: scale(4); opacity: 0; }
  }
  @keyframes btnPress {
    0%   { transform: scale(1); }
    40%  { transform: scale(0.94); }
    100% { transform: scale(1); }
  }
  @keyframes pulse {
    0%,100% { opacity: 1; } 50% { opacity: .5; }
  }
  button, [role="button"] {
    position: relative; overflow: hidden;
    transition: transform .12s, box-shadow .12s;
  }
  button:active, [role="button"]:active {
    animation: btnPress .18s ease;
  }
  .ripple-wave {
    position: absolute; border-radius: 50%;
    background: rgba(255,255,255,0.35);
    pointer-events: none;
    animation: ripple 0.55s ease-out forwards;
  }
  * { box-sizing: border-box; }
  ::-webkit-scrollbar { width: 5px; height: 5px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: rgba(128,128,160,0.3); border-radius: 10px; }
  ::-webkit-scrollbar-thumb:hover { background: rgba(128,128,160,0.55); }
`;

function GlobalStyle({ dark }) {
  // 테마 CSS 변수 — dark/light 전환 시마다 갱신
  useEffect(() => {
    if (!document.getElementById("workend-global")) {
      const el = document.createElement("style");
      el.id = "workend-global";
      el.textContent = GLOBAL_STYLE;
      document.head.appendChild(el);
    }
    let varStyle = document.getElementById("workend-vars");
    if (!varStyle) {
      varStyle = document.createElement("style");
      varStyle.id = "workend-vars";
      document.head.appendChild(varStyle);
    }
    const T = dark ? DARK : LIGHT;
    varStyle.textContent = `
      :root {
        --wk-text:       ${T.text};
        --wk-text-sub:   ${T.textSub};
        --wk-text-muted: ${T.textMuted};
        --wk-surface:    ${T.surface};
        --wk-bg:         ${T.bg};
        --wk-accent:     ${T.accent};
        --wk-border:     ${T.border};
      }
      select { color: var(--wk-text); background: var(--wk-surface); }
      option { color: var(--wk-text); background: var(--wk-surface); }
      input::placeholder, textarea::placeholder { color: var(--wk-text-muted); opacity: 1; }
      input[type="date"], input[type="time"] { color-scheme: ${dark ? "dark" : "light"}; }
    `;
  }, [dark]);

  // 전역 ripple 클릭 이펙트 — 한 번만 등록
  useEffect(() => {
    const onClick = (e) => {
      const target = e.target.closest("button, [role='button']");
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 2;
      const x = e.clientX - rect.left - size / 2;
      const y = e.clientY - rect.top  - size / 2;
      const wave = document.createElement("span");
      wave.className = "ripple-wave";
      wave.style.cssText = `width:${size}px;height:${size}px;left:${x}px;top:${y}px;`;
      target.appendChild(wave);
      setTimeout(() => wave.remove(), 600);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}

// 생성 중 화면: 주기적으로 프로젝트 폴링 + 타임아웃 탈출
function CreatingTimeout({ onEscape, onProjectFound, T }) {
  const [elapsed, setElapsed] = useState(0);
  const [polling, setPolling] = useState(false);

  // 1초마다 경과 시간 증가
  useEffect(() => {
    const t = setInterval(() => setElapsed(s => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  // 5초마다 프로젝트 자동 폴링 (Realtime 놓쳤을 때 대비)
  useEffect(() => {
    if (elapsed > 0 && elapsed % 5 === 0 && !polling) {
      setPolling(true);
      if (onProjectFound) onProjectFound().finally(() => setPolling(false));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed]);

  return (
    <div style={{ marginTop: 16 }}>
      <p style={{ ...SS.t11, color:T.textMuted }}>
        {polling ? "🔍 프로젝트 확인 중..." : `${elapsed}초 경과`}
      </p>
      {elapsed >= 15 && (
        <div style={{ marginTop: 12 }}>
          <p style={{ color: T.warn, fontSize: 12, marginBottom: 8 }}>⚠️ 자동 전환이 안 된다면 수동으로 이동하세요.</p>
          <button onClick={onEscape}
            style={{ padding: "8px 20px", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 9, color: T.textSub, fontSize: 13, cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>
            프로젝트 목록 새로고침
          </button>
        </div>
      )}
    </div>
  );
}

function AppInner() {
  // ─── 전역 상태 useReducer 통합 (useState 18개 → 1개) ─────────────
  const _initLang = () => { safeLS.str(LANG_KEY, "ko") };
  const _init = {
    dark:false, screen:"loading", shareView:null, advisorProjects:[],
    lang:_initLang(), projects:[], active:null, tab:"dashboard",
    onStep:0, onData:{}, loginName:"", currentAccount:null,
    currentUser:null, toast:null, loading:true, isCreating:false,
    notifications:[], sideCollapsed:false,
  };
  const _reducer = (s, a) => {
    switch (a.type) {
      case "SET":      return { ...s, ...a.payload };
      case "SET_AUTH": return { ...s, currentAccount:a.account, currentUser:a.user, loginName:a.name };
      case "LOGOUT":   return { ..._init, loading:false, screen:"login", dark:s.dark, lang:s.lang };
      case "ADD_NOTIF": return { ...s, notifications: [a.payload, ...s.notifications].slice(0, 30) };
      case "CLR_NOTIF": return { ...s, notifications: Array.isArray(a.payload) ? a.payload : [] };
      default:         return s;
    }
  };
  const [_s, _d] = useReducer(_reducer, _init);
  const { dark, screen, shareView, advisorProjects, lang, projects, active,
          tab, onStep, onData, loginName, currentAccount, currentUser,
          toast, loading, isCreating, notifications, sideCollapsed } = _s;

  const _set      = (k,v) => _d({ type:"SET", payload:{ [k]: typeof v==="function"?v(_s[k]):v } });
  const setDark            = v => _set("dark",v);
  const setScreen          = v => _set("screen",v);
  const setShareView       = v => _set("shareView",v);
  const setAdvisorProjects = v => _set("advisorProjects",v);
  const setLang            = v => { _set("lang",v); try{localStorage.setItem("workend_lang",v);}catch{} };
  const setProjects        = v => _set("projects",v);
  const setActive          = v => _set("active",v);
  const setTab             = v => _set("tab",v);
  const setOnStep          = v => _set("onStep",v);
  const setOnData          = v => _set("onData",v);
  const setLoginName       = v => _set("loginName",v);
  const setCurrentAccount  = v => _set("currentAccount",v);
  const setCurrentUser     = v => _set("currentUser",v);
  const setToast           = v => _set("toast",v);
  const setLoading         = v => _set("loading",v);
  const setIsCreating      = v => _set("isCreating",v);
  const setNotifications   = v => _set("notifications",v);
  const setSideCollapsed   = v => _set("sideCollapsed",v);
  const clearNotifs = (arr) => _d({ type: "CLR_NOTIF", payload: arr });
  const addNotif = (text, icon="🔔") => _d({ type:"ADD_NOTIF", payload:{
    id: uid(), text, icon,
    time: new Date().toLocaleTimeString("ko-KR", { hour:"2-digit", minute:"2-digit" }),
    read: false,
  }});

  const T   = dark ? DARK : LIGHT;
  const t   = (key) => (TRANSLATIONS[lang] || TRANSLATIONS.ko)[key] || key;
  const sideW = sideCollapsed ? 60 : 220;

  const handleUpdateProfile = async (updates) => {
    if (!currentAccount) return;
    await sbUpdateAccount(currentAccount.id, updates);
    const merged = { ...currentAccount, ...updates };
    if (updates.name) merged.name = updates.name;
    if (updates.studentId !== undefined) merged.student_id = updates.studentId;
    if (updates.school    !== undefined) merged.school     = updates.school;
    if (updates.department!== undefined) merged.department = updates.department;
    if (updates.email     !== undefined) merged.email      = updates.email;
    setCurrentAccount(merged);
    if (updates.name) setLoginName(updates.name);
    try {
      const sess = JSON.parse(localStorage.getItem(SESSION_KEY) || "{}");
      localStorage.setItem(SESSION_KEY, JSON.stringify({ ...sess, displayName: updates.name||sess.displayName }));
    } catch {}
    notify("✅ 프로필이 저장되었습니다.");
  };

  // 실시간 공동 온보딩 전용 state (App 수준 아닌 기능 전용)
  const [drafts, setDrafts]               = useState([]);
  const [activeDraftId, setActiveDraftId] = useState(null);
  const [realtimeDraftId, setRealtimeDraftId]     = useState(null);
  const [realtimeDraftCode, setRealtimeDraftCode] = useState(null);
  const [isOwnerDraft, setIsOwnerDraft]           = useState(true);

  const [draftParticipants, setDraftParticipants] = useState([]);   // 현재 참가자 목록
  const realtimeChannelRef = useRef(null);                          // Realtime 채널 ref
  const projectRealtimeRef = useRef(null);                          // 프로젝트 Realtime 채널
  const currentAccountRef  = useRef(null);                          // 최신 currentAccount ref
  const draftSyncTimerRef  = useRef(null);                          // draft DB sync debounce timer
  useEffect(() => { currentAccountRef.current = currentAccount; }, [currentAccount]);

  const notify = (msg, type = "ok") => { setToast({ msg, type }); setTimeout(() => setToast(null), 2500); };
  const syncProject = updated => { setActive(updated); setProjects(ps => ps.map(x => x.id === updated.id ? updated : x)); };

  // 화면 전환 헬퍼 — SESSION에 마지막 화면 저장
  const goProject = (proj, tabName = "dashboard") => {
    setActive(proj); setTab(tabName); setScreen("project");
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      const sess = raw ? JSON.parse(raw) : {};
      localStorage.setItem(SESSION_KEY, JSON.stringify({ ...sess, lastScreen: "project", lastProjectId: proj.id, lastTab: tabName }));
    } catch {}
  };
  const goProjects = () => {
    setScreen("projects");
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      const sess = raw ? JSON.parse(raw) : {};
      localStorage.setItem(SESSION_KEY, JSON.stringify({ ...sess, lastScreen: "projects", lastProjectId: null }));
    } catch {}
  };

  // ── 프로젝트 Realtime 구독 (tasks, procedures, project_members 변경 감지)
  const subscribeProject = useCallback((projectId) => {
    if (projectRealtimeRef.current) {
      supabase.removeChannel(projectRealtimeRef.current);
      projectRealtimeRef.current = null;
    }
    const reload = async () => {
      const aid = currentAccountRef.current?.id;
      if (!aid) return;
      try {
        // 전체 재조회 대신 해당 프로젝트만 조회 (다른 프로젝트로 덮어쓰기 방지)
        const [projData, rolesData] = await Promise.all([
          supabase.from("projects").select(`
            id, name, topic, start_date, end_date, owner_account_id, invite_code, created_at, flow_graph, gantt_edit_perm, meeting_slots, advisor_account_id,
            procedures ( id, name, icon, color, order_index,
              tasks ( id, procedure_id, title, member_id, status, note, files, deadline, comments, start_date, start_time, deadline_time, locked, helpers )
            ),
            project_members ( id, user_id, account_id, role, users ( id, name, account_id ) )
          `).eq("id", projectId).single(),
          supabase.from("member_roles").select("*").eq("project_id", projectId),
        ]);
        if (projData.data) {
          const updated = dbProjectToApp(projData.data, rolesData.data || []);
          // projects 목록 갱신 + active는 현재 보고 있는 프로젝트일 때만 갱신
          setProjects(ps => ps.map(x => x.id === projectId ? updated : x));
          setActive(prev => prev?.id === projectId ? updated : prev);
        }
      } catch {}
    };
    const ch = supabase.channel(`project-${projectId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks",      filter: `project_id=eq.${projectId}` }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "procedures", filter: `project_id=eq.${projectId}` }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "projects",   filter: `id=eq.${projectId}` },         reload)
      // member_roles는 Realtime 제외 — handleUpdateMemberRole에서 직접 onUpdate로 반영
      // (Realtime reload가 optimistic update를 덮어쓰는 버그 방지)
      .subscribe();
    projectRealtimeRef.current = ch;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 활성 프로젝트 변경 시 구독 전환
  useEffect(() => {
    if (active?.id) { subscribeProject(active.id); }
    return () => {
      if (projectRealtimeRef.current) { supabase.removeChannel(projectRealtimeRef.current); projectRealtimeRef.current = null; }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id]);

  // ── 세션 자동 복원: OAuth 콜백 처리만, 일반 세션은 로그인 화면 먼저 표시
  useEffect(() => {
    const restore = async () => {
      const hash = window.location.hash;
      const search = window.location.search;
      const hasOAuthCallback = hash.includes("access_token") || search.includes("code=");

      if (hasOAuthCallback) {
        // Google OAuth 콜백 처리
        try {
          const { data: { session }, error } = await supabase.auth.getSession();
          if (!session) {
            if (error && process.env.NODE_ENV === "development") console.warn("OAuth session error:", error.message);
            window.history.replaceState({}, document.title, window.location.pathname);
            setLoading(false);
            return;
          }
          window.history.replaceState({}, document.title, window.location.pathname);
          const email = session.user.email;
          const displayName = session.user.user_metadata?.full_name
            || session.user.user_metadata?.name
            || email?.split("@")[0] || "사용자";
          let account = null;
          try {
            const { data: existing } = await supabase.from("accounts").select("*").eq("username", email).maybeSingle();
            if (existing) { account = existing; }
            else {
              const { data: upserted, error: upsErr } = await supabase.from("accounts")
                .upsert({ username: email, name: displayName, pw_hash: "oauth2:" + session.user.id }, { onConflict: "username" })
                .select().maybeSingle();
              if (upsErr) {
                const { data: retry } = await supabase.from("accounts").select("*").eq("username", email).maybeSingle();
                account = retry;
              } else { account = upserted; }
            }
          } catch (e) { if (process.env.NODE_ENV === "development") console.warn("[Google] account error:", e); }
          if (!account) { setLoading(false); return; }
          const user = await sbGetOrCreateUserForAccount(account);
          setCurrentAccount(account); setCurrentUser(user);
          setLoginName(account.name || displayName);
          safeLS.set(SESSION_KEY, { username: account.username })
          setDrafts(loadDrafts(account.username));
          const projs = await sbGetMyProjects(account.id);
          setProjects(projs); setScreen("projects");
          const isExisting = !!account.created_at && new Date(account.created_at) < new Date(Date.now() - 10000);
          notify(isExisting ? `환영합니다, ${account.name}님! 기존 계정과 연동되었습니다. 👋` : `환영합니다, ${displayName}님! 🎉`);
        } catch (e) { if (process.env.NODE_ENV === "development") console.warn("OAuth restore error:", e); }
        finally { setLoading(false); }
        return;
      }

      // 일반 username/pw 세션 복원 (새로고침 대응)
      // sessionStorage에 'refreshed' 플래그가 있으면 새로고침 → 세션 복원
      // 없으면 최초 접속(탭 새로 열기) → 로그인 화면
      // 교수 공유 링크 감지: ?shareToken=xxx
      const urlParams = new URLSearchParams(window.location.search);
      const shareToken = urlParams.get("shareToken");
      if (shareToken) {
        setShareView({ token: shareToken });
        setScreen("share");
        setLoading(false);
        return;
      }

      const isRefresh = sessionStorage.getItem("workend_refreshed");
      if (!isRefresh) {
        // 최초 접속: 로그인 화면으로
        sessionStorage.setItem("workend_refreshed", "1");
        setScreen("login"); setLoading(false); return;
      }
      // 새로고침: 세션 복원 시도
      try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (!raw) { setScreen("login"); setLoading(false); return; }
        const { username, lastScreen, lastProjectId, lastTab } = JSON.parse(raw);
        if (!username) { setScreen("login"); setLoading(false); return; }
        const account = await sbGetAccountByUsername(username);
        if (!account) { localStorage.removeItem(SESSION_KEY); setScreen("login"); setLoading(false); return; }
        const user = await sbGetOrCreateUserForAccount(account);
        setCurrentAccount(account); setCurrentUser(user);
        setLoginName(account.name || account.username);
        const freshDrafts = loadDrafts(account.username); // 새로고침 후 최신 draft 반영
        setDrafts(freshDrafts);
        const projs = await sbGetMyProjects(account.id);
        setProjects(projs);
        // 마지막 화면 복원
        if (lastScreen === "project" && lastProjectId) {
          const lastProj = projs.find(p => p.id === lastProjectId);
          if (lastProj) {
            setActive(lastProj);
            setTab(lastTab || "dashboard");
            setScreen("project");
          } else { setScreen("projects"); }
        } else {
          setScreen("projects");
        }
        const todayStr = new Date().toISOString().slice(0, 10);
        const dn = account.name || account.username;
        const overdueCount = projs.flatMap(p =>
          p.procedures.flatMap(proc => proc.tasks.filter(t => t.memberName === dn && t.deadline && t.deadline < todayStr && t.status !== "done"))
        ).length;
        if (overdueCount > 0) setTimeout(() => addNotif(`⚠️ 기한 초과 작업이 ${overdueCount}개 있습니다!`, "⚠️"), 600);
      } catch { localStorage.removeItem(SESSION_KEY); setScreen("login"); }
      finally { setLoading(false); }
    };
    restore();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── 온보딩 중 새로고침/탭닫기 시 자동 임시저장
  // stale closure 방지: ref로 최신값 유지
  const onboardSaveRef = useRef({});
  useEffect(() => {
    onboardSaveRef.current = { onData, onStep, activeDraftId, username: currentAccount?.username || "" };
  }, [onData, onStep, activeDraftId, currentAccount]);

  useEffect(() => {
    if (screen !== "onboard") return;
    const handleBeforeUnload = () => {
      const { onData: d, onStep: s, activeDraftId: aid, username } = onboardSaveRef.current;
      if (!d || (!d.projectName && !(d.members?.length > 0) && !d.topic)) return;
      const dataToSave = { ...d, lastStep: s };
      const id = aid || uid();
      try {
        const existing = loadDrafts(username);
        const idx = existing.findIndex(x => x.id === id);
        const entry = { id, data: dataToSave, savedAt: new Date().toLocaleString("ko-KR"), projectName: dataToSave.projectName || "이름 없음" };
        const next = idx >= 0 ? existing.map((x, i) => i === idx ? entry : x) : [...existing, entry];
        saveDrafts(next, username);
      } catch {}
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [screen]);
  const upsertDraft = (draftId, data) => {
    const id = draftId || uid();
    const username = currentAccount?.username || "";
    setDrafts(prev => {
      const idx = prev.findIndex(d => d.id === id);
      const entry = { id, data, savedAt: new Date().toLocaleString("ko-KR"), projectName: data.projectName || "이름 없음" };
      const next = idx >= 0 ? prev.map((d, i) => i === idx ? entry : d) : [...prev, entry];
      saveDrafts(next, username);
      return next;
    });
    return id;
  };
  const deleteDraft = (draftId) => {
    const username = currentAccount?.username || "";
    setDrafts(prev => { const next = prev.filter(d => d.id !== draftId); saveDrafts(next, username); return next; });
  };
  // 이전 단일 키 호환성 제거 + 공용 초안 키 제거
  useEffect(() => {
    try { localStorage.removeItem("workend_draft"); } catch {}
    try { localStorage.removeItem(DRAFTS_KEY); } catch {} // 계정 없는 공용 키 제거 (이상민 4개 포함)
    // 이전 형식 키 패턴 정리 (workend_drafts 자체 및 구버전)
    try {
      Object.keys(localStorage).forEach(k => {
        if (k === DRAFTS_KEY) localStorage.removeItem(k);
      });
    } catch {}
  }, []);

  // ─── Realtime 구독 (공동 온보딩) ────────────────────────────────
  const subscribeToRealtimeDraft = (draftId) => {
    if (realtimeChannelRef.current) {
      supabase.removeChannel(realtimeChannelRef.current);
      realtimeChannelRef.current = null;
    }
    const channel = supabase
      .channel("draft-" + draftId)
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "project_drafts",
        filter: `id=eq.${draftId}`,
      }, payload => {
        const updated = payload.new;
        const newData = updated.data || {};
        const newParts = updated.participants || [];

        // _creating 신호: 팀장이 프로젝트 생성 중 (_finishedProjectId가 없을 때만)
        if (newData._creating === true && !newData._finishedProjectId) {
          setScreen("creating");
          return;
        }

        // _finishedProjectId가 있으면 생성 완료 → 팀원 화면 전환
        if (newData._finishedProjectId) {
          const aid = currentAccountRef.current?.id;
          if (!aid) { setScreen("projects"); return; }
          const tryGoProject = (retries = 3) => {
            sbGetMyProjects(aid).then(projs => {
              setProjects(projs);
              const proj = projs.find(p => p.id === newData._finishedProjectId);
              if (proj) {
                goProject(proj);
                notify("🎉 프로젝트 생성 완료! 참가합니다.");
              } else if (retries > 0) {
                setTimeout(() => tryGoProject(retries - 1), 1500);
              } else {
                setScreen("projects");
              }
            }).catch(() => setScreen("projects"));
          };
          tryGoProject();
          unsubscribeRealtimeDraft();
          return;
        }

        // 일반 데이터 업데이트 — DB data를 그대로 사용 (participants→members 재merge 제거)
        // handleJoinRealtimeDraft에서 이미 members에 추가 + sbUpdateDraftData로 저장했으므로 중복 merge 불필요
        setOnData(newData);
        setDraftParticipants(newParts);
      })
      .subscribe();
    realtimeChannelRef.current = channel;
  };

  const unsubscribeRealtimeDraft = () => {
    if (realtimeChannelRef.current) {
      supabase.removeChannel(realtimeChannelRef.current);
      realtimeChannelRef.current = null;
    }
    setRealtimeDraftId(null);
    setRealtimeDraftCode(null);
    setDraftParticipants([]);
  };

  // 팀장: 온보딩 시작 시 draft 생성 — 자기 자신도 참가자로 등록
  const handleCreateRealtimeDraft = async () => {
    if (!currentAccount) return;
    try {
      // 팀장 본인도 members에 포함
      const ownerMember = { id: "self", name: loginName };
      const initialData = { members: [ownerMember] };
      const draft = await sbCreateDraft(currentAccount.id, initialData);
      setRealtimeDraftId(draft.id);
      setRealtimeDraftCode(draft.invite_code);
      setIsOwnerDraft(true);
      subscribeToRealtimeDraft(draft.id);
      return draft;
    } catch (e) {
      notify("공동 작업 초안 생성 실패: " + e.message, "err");
      return null;
    }
  };

  // 팀원: 초대 코드로 draft 참가
  const handleJoinRealtimeDraft = async (code) => {
    try {
      const draft = await sbGetDraftByCode(code);
      if (!draft) throw new Error("유효하지 않은 초대 코드입니다.");
      // 참가자로 등록 (#3: participants에 추가 → Realtime으로 팀장 화면에 반영)
      await sbJoinDraft(draft.id, {
        accountId: currentAccount.id,
        name: loginName,
        joinedAt: new Date().toISOString(),
      });
      // 현재 data에 내 이름을 members에 추가해서 DB 업데이트 (중복 방지)
      const curData = draft.data || {};
      const curMembers = curData.members || [];
      // 이름+accountId 기준 중복 체크
      const alreadyIn = curMembers.find(m => m.name === loginName || m.accountId === currentAccount.id);
      const newMembers = alreadyIn ? curMembers : [...curMembers, { id: uid(), name: loginName, accountId: currentAccount.id }];
      if (!alreadyIn) {
        await sbUpdateDraftData(draft.id, { ...curData, members: newMembers });
      }
      setRealtimeDraftId(draft.id);
      setRealtimeDraftCode(draft.invite_code);
      setIsOwnerDraft(false);
      setOnData({ ...curData, members: newMembers }); // 중복 없이
      setDraftParticipants([...(draft.participants || []), { accountId: currentAccount.id, name: loginName }]);
      subscribeToRealtimeDraft(draft.id);
      notify(`✅ 공동 작업에 참가했습니다!`);
      setScreen("onboard");
      setOnStep(0);
      return draft;
    } catch (e) {
      notify(e.message || "참가 실패", "err");
      return null;
    }
  };

  // onData가 바뀔 때마다 DB draft에도 저장 (팀장만)
  const syncOnDataToRealtimeDraft = useCallback(async (data) => {
    if (!realtimeDraftId || !isOwnerDraft) return;
    try { await sbUpdateDraftData(realtimeDraftId, data); } catch {}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [realtimeDraftId, isOwnerDraft]);

  const handleLogin = async (username, pw) => {
    setLoading(true);
    try {
      const account = await sbGetAccountByUsername(username);
      if (!account) throw new Error("존재하지 않는 아이디입니다.");
      // SHA-256 우선 비교, 구버전 해시 폴백 (자동 업그레이드)
      const newHash = await sha256(pw);
      const oldHash = legacyHash(pw);
      if (account.pw_hash !== newHash && account.pw_hash !== oldHash) {
        throw new Error("아이디 또는 비밀번호가 올바르지 않습니다.");
      }
      // 구버전 해시 계정 → SHA-256으로 자동 업그레이드 (조용히)
      if (account.pw_hash === oldHash) {
        try { await supabase.from("accounts").update({ pw_hash: newHash }).eq("id", account.id); } catch {}
      }
      const user = await sbGetOrCreateUserForAccount(account);
      setCurrentAccount(account); setCurrentUser(user);
      setLoginName(account.name || account.username);
      // account_type: DB 값 최우선, DB 컬럼 없을 때만 localStorage 보조
      const dbType = account.account_type; // DB에 컬럼 있으면 여기서 옴
      const cachedType = (() => { try { return JSON.parse(localStorage.getItem(SESSION_KEY)||"{}").accountType||"student"; } catch { return "student"; } })();
      // DB값이 명시적으로 존재하면 DB 우선, 없으면 캐시 (마이그레이션 중 호환)
      const storedType = (dbType && dbType !== "student") ? dbType : (dbType === "student" ? "student" : cachedType);
      const mergedAccount = { ...account, account_type: storedType };
      setCurrentAccount(mergedAccount);
      safeLS.set(SESSION_KEY, { username: account.username, accountType: storedType })
      setDrafts(loadDrafts(account.username));
      const projs = await sbGetMyProjects(account.id);
      setProjects(projs);
      if (storedType === "professor") {
        const ap = await sbGetAdvisorProjects(account.id).catch(() => []);
        setAdvisorProjects(ap);
      }
      setScreen("projects");
      notify(`환영합니다, ${account.name || account.username}님! 👋`);
      const todayStr = new Date().toISOString().slice(0, 10);
      const displayName = account.name || account.username;
      const overdueCount = projs.flatMap(p =>
        p.procedures.flatMap(proc =>
          proc.tasks.filter(t => (t.memberName === displayName) && t.deadline && t.deadline < todayStr && t.status !== "done")
        )
      ).length;
      if (overdueCount > 0) setTimeout(() => addNotif(`⚠️ 기한이 초과된 내 작업이 ${overdueCount}개 있습니다. 확인해주세요!`, "⚠️"), 500);
    } catch (e) { throw e; }
    finally { setLoading(false); }
  };
  const handleSignup = async (username, displayName, pw, accountType = "student", studentId = "", school = "", department = "") => {
    setLoading(true);
    try {
      const exists = await sbCheckUsernameExists(username);
      if (exists) throw new Error("이미 사용 중인 아이디입니다.");
      const account = await sbCreateAccount(username, displayName, await sha256(pw), accountType, studentId);
      // school/department 추가 저장 (컬럼 없으면 무시)
      if (school || department) {
        try { await sbUpdateAccount(account.id, { school, department }); } catch {}
      }
      const user = await sbGetOrCreateUserForAccount(account);
      setCurrentAccount({ ...account, school, department }); setCurrentUser(user);
      setLoginName(account.name || account.username);
      try { localStorage.setItem(SESSION_KEY, JSON.stringify({ username: account.username, accountType })); } catch {}
      setDrafts([]);
      const projs = await sbGetMyProjects(account.id);
      setProjects(projs);
      if (accountType === "professor") {
        const ap = await sbGetAdvisorProjects(account.id).catch(() => []);
        setAdvisorProjects(ap);
      }
      setScreen("projects");
      notify(`가입 완료! 환영합니다, ${displayName}님! 🎉`);
    } catch (e) { throw e; }
    finally { setLoading(false); }
  };
  const handleLogout = () => {
    setScreen("login"); setProjects([]); setActive(null);
    setLoginName(""); setCurrentAccount(null); setCurrentUser(null);
    setOnData({}); setOnStep(0); setActiveDraftId(null);
    setDrafts([]);
    unsubscribeRealtimeDraft();
    safeLS.del(SESSION_KEY)
    try { sessionStorage.removeItem("workend_refreshed"); } catch {} // 로그아웃 후 재접속 시 로그인 화면
    notify("로그아웃 되었습니다.");
  };
  const handleCreateProject = async (data) => {
    if (isCreating) return;
    setIsCreating(true);
    // 팀원들에게 "생성 중" 신호 전송
    if (realtimeDraftId) {
      sbUpdateDraftData(realtimeDraftId, { ...data, _creating: true }).catch(() => {});
    }
    try {
      const projectName = (data.projectName || "").trim() || "새 프로젝트";
      const onboardMembers = data.members || [];
      // 이름 기준 중복 제거 (같은 이름은 accountId 있는 것 우선)
      const dedupedMembers = [];
      const seenNames = new Set();
      // accountId 있는 것 먼저
      [...onboardMembers].sort((a, b) => (b.accountId ? 1 : 0) - (a.accountId ? 1 : 0)).forEach(m => {
        if (!seenNames.has(m.name)) { seenNames.add(m.name); dedupedMembers.push(m); }
      });
      const rawOthers = dedupedMembers.filter(m => m.id !== "self");
      // 가입된 참가자는 account_id로 기존 user 조회, 미가입자는 이름으로 생성
      const otherUsers = await Promise.all(rawOthers.map(async m => {
        if (m.accountId) {
          // Realtime 공동작업으로 추가된 가입 유저 — users 테이블에서 account_id로 조회
          const { data: existingUser } = await supabase.from("users").select("*").eq("account_id", m.accountId).maybeSingle();
          if (existingUser) return existingUser;
          // 없으면 account 기반으로 생성
          const acc = await sbGetAccountByUsername(m.username || m.name).catch(() => null);
          if (acc) return sbGetOrCreateUserForAccount(acc);
        }
        return sbCreateMemberByName(m.name);
      }));
      const dbUserMap = { "self": { ...currentUser, account_id: currentAccount.id } };
      rawOthers.forEach((om, i) => { dbUserMap[om.id] = otherUsers[i]; });
      const onboardRoles = data.roles || BASE_ROLES.map(r => ({ ...r }));
      const roleAssignments = data.roleAssignments || {};
      const roleById = Object.fromEntries(onboardRoles.map(r => [r.id, r]));
      const memberUsers = dedupedMembers.map(om => {
        const dbUser = dbUserMap[om.id];
        if (!dbUser) return null;
        const assign = roleAssignments[om.id] || {};
        const toRole = rid => rid && roleById[rid] ? { name: roleById[rid].name, icon: roleById[rid].icon, color: roleById[rid].color } : null;
        return { ...dbUser, memberRoles: { lead: toRole(assign.lead), support1: toRole(assign.support1), support2: toRole(assign.support2) } };
      }).filter(Boolean);
      const proceduresWithFlow = Object.assign(data.procedures || [], { _flowGraph: data.flowGraph || null });

      // ── 지도교수 + 폴더: 프로젝트 생성 전에 먼저 준비 ──────────
      // 안전장치: advisorAccountId가 없어도 advisorUsername이 있으면 직접 조회
      let resolvedAdvisorId = data.advisorAccountId || null;
      if (!resolvedAdvisorId && (data.advisorUsername || "").trim()) {
        try {
          const { data: acc } = await supabase.from("accounts")
            .select("id, account_type").eq("username", data.advisorUsername.trim()).maybeSingle();
          if (acc?.account_type === "professor") resolvedAdvisorId = acc.id;
        } catch {}
      }

      if (data.advisorUsername || data.courseName) {
        notify(`🔍 교수: ${resolvedAdvisorId ? "연결됨" : `"${data.advisorUsername||""}" 없음`} | 과목: ${data.courseName || "없음"}`);
      }
      const profAdvisorId = resolvedAdvisorId;
      const courseName    = (data.courseName || "").trim();
      let   folderId      = null;
      const meetingSlotsMeta = {};

      if (profAdvisorId) {
        meetingSlotsMeta._profAdvisorId = profAdvisorId;
        if (courseName) meetingSlotsMeta._courseName = courseName;

        if (courseName) {
          try {
            const existingFolders = await sbGetProfFolders(profAdvisorId);
            const matched = existingFolders.find(f => f.name === courseName);
            if (matched) {
              folderId = matched.id;
            } else {
              const newFolder = await sbCreateProfFolder(profAdvisorId, courseName);
              folderId = newFolder.id;
              notify(`📁 "${courseName}" 폴더가 교수님 계정에 생성됐습니다.`);
            }
          } catch (e) {
            notify(`폴더 생성 실패: ${e?.message || "오류"}`, "err");
          }
        } else if (data.profFolderId && data.profFolderId !== "__new__") {
          folderId = data.profFolderId;
        }

        if (folderId) meetingSlotsMeta._profFolderId = folderId;
      }

      // ── 프로젝트 생성 (meeting_slots 포함해서 한 번에 INSERT) ──
      const created = await sbCreateProject({
        name: projectName, topic: data.topic || "",
        startDate: data.startDate || null, endDate: data.endDate || null,
        ownerAccountId: currentAccount.id, ownerUserId: currentUser.id,
        members: memberUsers, procedures: proceduresWithFlow,
        advisorAccountId: profAdvisorId,
        meetingSlotsMeta: Object.keys(meetingSlotsMeta).length > 0 ? meetingSlotsMeta : null,
      });

      // ── 이중 안전장치: INSERT 후 별도 UPDATE로도 저장 (설정탭과 동일한 방식) ──
      if (profAdvisorId) {
        const meta = { _profAdvisorId: profAdvisorId };
        if (folderId) meta._profFolderId = folderId;
        if (courseName) meta._courseName = courseName;

        // meeting_slots 업데이트 (에러 시 notify로 표시)
        const { error: msErr } = await supabase.from("projects")
          .update({ meeting_slots: meta })
          .eq("id", created.id);
        if (msErr) notify(`⚠️ 교수 정보 저장 실패: ${msErr.message}`, "err");

        // advisor_account_id 컬럼이 있으면 저장 시도
        await sbUpdateProject(created.id, { advisorAccountId: profAdvisorId }).catch(() => {});
      } else if ((data.advisorUsername || "").trim()) {
        // profAdvisorId가 null인데 username이 있으면 — 조회 실패 알림
        notify(`⚠️ 지도교수 "${data.advisorUsername}" 연동 실패. 프로젝트 생성 후 설정 탭에서 다시 지정해주세요.`, "err");
      }

      // ── 폴더 배정 (project_folder_assignments 테이블 있으면 추가 저장) ──
      if (folderId) await sbAssignProjectToFolder(created.id, folderId).catch(() => {});

      // 생성된 프로젝트만 빠르게 조회 (advisor_account_id는 컬럼 없을 수 있어 제외)
      const [newProjData, allRoles] = await Promise.all([
        supabase.from("projects").select(`
          id, name, topic, start_date, end_date, owner_account_id, invite_code, created_at, flow_graph, gantt_edit_perm, meeting_slots,
          procedures ( id, name, icon, color, order_index,
            tasks ( id, procedure_id, title, member_id, status, note, files, deadline, comments, start_date, start_time, deadline_time, locked, helpers )
          ),
          project_members ( id, user_id, account_id, role, users ( id, name, account_id ) )
        `).eq("id", created.id).single(),
        supabase.from("member_roles").select("*").eq("project_id", created.id),
      ]);
      const newProj = newProjData.data ? dbProjectToApp(newProjData.data, allRoles.data || []) : null;
      if (newProj) {
        setProjects(prev => [...prev.filter(p => p.id !== newProj.id), newProj]);
        // 구독을 먼저 해제하고 새 프로젝트로 이동
        if (projectRealtimeRef.current) {
          supabase.removeChannel(projectRealtimeRef.current);
          projectRealtimeRef.current = null;
        }
        setActive(newProj);
        setTab("dashboard");
        setScreen("project");
        try {
          const raw = localStorage.getItem(SESSION_KEY);
          const sess = raw ? JSON.parse(raw) : {};
          localStorage.setItem(SESSION_KEY, JSON.stringify({ ...sess, lastScreen: "project", lastProjectId: newProj.id, lastTab: "dashboard" }));
        } catch {}
        // 프로젝트 열린 후 advisor 정보가 아직 없으면 재시도 (UPDATE 실패 대비)
        if (profAdvisorId && !newProj.advisorAccountId) {
          setTimeout(async () => {
            const meta2 = { _profAdvisorId: profAdvisorId };
            if (folderId) meta2._profFolderId = folderId;
            if (courseName) meta2._courseName = courseName;
            await supabase.from("projects").update({ meeting_slots: meta2 }).eq("id", newProj.id).catch(() => {});
            await sbUpdateProject(newProj.id, { advisorAccountId: profAdvisorId }).catch(() => {});
            // 프로젝트 state 업데이트
            setProjects(prev => prev.map(p => p.id === newProj.id
              ? { ...p, advisorAccountId: profAdvisorId, meetingSlots: { ...p.meetingSlots, ...meta2 }, profFolderId: folderId || p.profFolderId }
              : p
            ));
          }, 1500);
        }
        setTimeout(() => subscribeProject(newProj.id), 2000);
      } else { setScreen("projects"); }
      // 완료된 초안 삭제
      if (activeDraftId) { deleteDraft(activeDraftId); setActiveDraftId(null); }

      // 공동작업: finishedProjectId 브로드캐스트만 (팀원 등록은 sbCreateProject에서 이미 완료)
      if (realtimeDraftId) {
        try {
          const { _creating, ...dataWithoutCreating } = data;
          await sbUpdateDraftData(realtimeDraftId, { ...dataWithoutCreating, _creating: false, _finishedProjectId: created.id });
          setTimeout(() => sbDeleteDraft(realtimeDraftId).catch(() => {}), 4000);
        } catch (e) { if (process.env.NODE_ENV === "development") console.warn("Realtime broadcast error:", e); }
        unsubscribeRealtimeDraft();
      }
      setOnData({}); setOnStep(0);
      notify("프로젝트가 생성되었습니다! 🎉");
    } catch (e) { notify(e.message, "err"); }
    finally { setIsCreating(false); }
  };
  const handleDeleteProject = async (id) => {
    setLoading(true);
    try {
      await sbDeleteProject(id); setProjects(ps => ps.filter(x => x.id !== id));
      if (active?.id === id) { setActive(null); setScreen("projects"); }
      notify("프로젝트가 삭제되었습니다.");
    } catch (e) { notify("삭제 실패: " + e.message, "err"); }
    finally { setLoading(false); }
  };
  const handleUpdateProject = async (id, updates) => {
    try {
      await sbUpdateProject(id, updates);
      const updated = { ...projects.find(p => p.id === id), ...updates };
      setProjects(ps => ps.map(p => p.id === id ? updated : p));
      if (active?.id === id) setActive(updated);
      notify("프로젝트 정보가 수정되었습니다.");
    } catch (e) { notify("수정 실패: " + e.message, "err"); }
  };
  const handleJoinByCode = async (code) => {
    setLoading(true);
    try {
      const proj = await sbGetProjectByInviteCode(code);
      if (!proj) throw new Error("유효하지 않은 초대 코드입니다.");
      const isProf = currentAccount?.account_type === "professor";
      await sbAcceptInvite(proj.id, currentAccount.id, currentUser.id, isProf ? "viewer" : "member");
      const projs = await sbGetMyProjects(currentAccount.id);
      setProjects(projs);
      notify(isProf ? "📚 교수 열람 모드로 프로젝트에 참여했습니다!" : "✅ 프로젝트에 참여했습니다!");
    } catch (e) { notify(e.message || "참여 실패", "err"); }
    finally { setLoading(false); }
  };
  const handleRegenCode = async (projectId) => {
    try {
      const newCode = await sbRegenInviteCode(projectId);
      setProjects(ps => ps.map(p => p.id === projectId ? { ...p, inviteCode: newCode } : p));
      if (active?.id === projectId) setActive(prev => ({ ...prev, inviteCode: newCode }));
      notify("초대 코드가 재발급되었습니다."); return newCode;
    } catch (e) { notify("재발급 실패: " + e.message, "err"); }
  };
  const updateProject = p => { setActive(p); setProjects(ps => ps.map(x => x.id === p.id ? p : x)); };

  const handleTaskChange = useCallback(async (project, procId, taskId, changes) => {
    try {
      // 재작업 감지: 완료→진행중/미진행으로 되돌아갈 때
      const currentTask = project.procedures.flatMap(p => p.tasks).find(t => t.id === taskId);
      if (currentTask?.status === "done" && changes.status && changes.status !== "done") {
        const newRework = (currentTask.reworkCount || 0) + 1;
        changes = { ...changes, reworkCount: newRework };
        notify(`⚠️ 재작업 감지 — "${currentTask.title}" 품질 점수에 영향을 줍니다. (재작업 ${newRework}회)`, "err");
      }
      await sbUpdateTask(taskId, changes);
      const updatedProject = {
        ...project,
        procedures: project.procedures.map(p =>
          p.id === procId ? { ...p, tasks: p.tasks.map(t => t.id === taskId ? { ...t, ...changes } : t) } : p
        ),
      };
      syncProject(updatedProject);
      // 작업 완료 시 알림
      if (changes.status === "done") {
        const task = project.procedures.flatMap(p => p.tasks).find(t => t.id === taskId);
        if (task) addNotif(`✅ "${task.title}" 작업이 완료되었습니다.`, "✅");
      }
    } catch (e) { notify("저장 실패: " + e.message, "err"); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notify]);
  const handleAddTask = async (project, procId, title, memberId = null, startDate = null, deadline = null) => {
    try {
      const created = await sbCreateTask({ projectId: project.id, procedureId: procId, title, memberId, startDate, deadline });
      const memberName = memberId ? project.members.find(m=>m.id===memberId)?.name || "미할당" : "미할당";
      const newTask = { id: created.id, title, memberId: memberId||"", memberName, status: "todo", note: "", files: [], deadline: deadline||"", startDate: startDate||"", comments: [], weight: "보조", reworkCount: 0, citations: [] };
      syncProject({ ...project, procedures: project.procedures.map(p => p.id === procId ? { ...p, tasks: [...p.tasks, newTask] } : p) });
      notify("작업이 추가되었습니다.");
    } catch (e) { notify("작업 추가 실패: " + e.message, "err"); }
  };
  const handleDeleteTask = async (project, procId, taskId) => {
    try {
      await sbDeleteTask(taskId);
      syncProject({ ...project, procedures: project.procedures.map(p => p.id === procId ? { ...p, tasks: p.tasks.filter(t => t.id !== taskId) } : p) });
      notify("작업이 삭제되었습니다.");
    } catch (e) { notify("삭제 실패: " + e.message, "err"); }
  };
  const handleAddProcedure = async (project, name) => {
    try {
      const created = await sbAddProcedure({ projectId: project.id, name: name || "새 단계", icon: "📌", color: "#6366f1", orderIndex: project.procedures.length });
      const newProc = { id: created.id, name: created.name, icon: created.icon, color: created.color, tasks: [] };
      const allProcs = [...project.procedures, newProc];
      const updatedProject = { ...project, procedures: allProcs };

      // flowGraph에도 새 노드 자동 추가
      const currentGraph = project.flowGraph || { nodes: [], edges: [] };
      const NODE_W = 120, NODE_H = 50;
      let newGraph;
      if (currentGraph.nodes.length > 0) {
        // 기존 노드 오른쪽에 배치
        const maxX = Math.max(...currentGraph.nodes.map(n => (n.x || 0) + NODE_W));
        const avgY = currentGraph.nodes.reduce((sum, n) => sum + (n.y || 80), 0) / currentGraph.nodes.length;
        const newNode = { id: "auto_" + created.id, procId: created.id, x: maxX + 50, y: Math.round(avgY) };
        newGraph = { nodes: [...currentGraph.nodes, newNode], edges: currentGraph.edges };
      } else if (allProcs.length > 1) {
        // 기존에 자동생성(저장 안 됨) 상태였으면 전체를 DB에 처음 저장
        newGraph = {
          nodes: allProcs.map((p, i) => ({ id: "auto_" + p.id, procId: p.id, x: 40 + i * (NODE_W + 50), y: 80 })),
          edges: allProcs.slice(0, -1).map((p, i) => ({ id: "ae_" + i, from: "auto_" + p.id, to: "auto_" + allProcs[i+1].id })),
        };
      } else {
        // 첫 번째 단계
        newGraph = { nodes: [{ id: "auto_" + created.id, procId: created.id, x: 40, y: 80 }], edges: [] };
      }

      await supabase.from("projects").update({ flow_graph: newGraph }).eq("id", project.id);
      updatedProject.flowGraph = newGraph;
      syncProject(updatedProject);
      notify("단계가 추가되었습니다.");
    } catch (e) { notify("단계 추가 실패: " + e.message, "err"); }
  };
  const handleUpdateProcedure = async (project, procId, updates) => {
    try {
      await sbUpdateProcedure(procId, updates);
      syncProject({ ...project, procedures: project.procedures.map(p => p.id === procId ? { ...p, ...updates } : p) });
    } catch (e) { notify("수정 실패: " + e.message, "err"); }
  };
  const handleDeleteProcedure = async (project, procId) => {
    try {
      await sbDeleteProcedure(procId);
      const updatedProject = { ...project, procedures: project.procedures.filter(p => p.id !== procId) };

      // flowGraph에서도 해당 노드 + 연결된 엣지 제거
      const currentGraph = project.flowGraph || { nodes: [], edges: [] };
      if (currentGraph.nodes.length > 0) {
        const removedNodeIds = currentGraph.nodes
          .filter(n => n.procId === procId)
          .map(n => n.id);
        if (removedNodeIds.length > 0) {
          const newGraph = {
            nodes: currentGraph.nodes.filter(n => n.procId !== procId),
            edges: currentGraph.edges.filter(e => !removedNodeIds.includes(e.from) && !removedNodeIds.includes(e.to)),
          };
          await supabase.from("projects").update({ flow_graph: newGraph }).eq("id", project.id);
          updatedProject.flowGraph = newGraph;
        }
      }

      syncProject(updatedProject);
      notify("단계가 삭제되었습니다.");
    } catch (e) { notify("삭제 실패: " + e.message, "err"); }
  };
  const handleReorderProcedures = async (project, newProcedures) => {
    try {
      await sbUpdateProcedureOrders(newProcedures);
      syncProject({ ...project, procedures: newProcedures });
    } catch (e) { notify("저장 실패: " + e.message, "err"); }
  };
  const handleFileUpload = async (project, procId, task, files) => {
    try {
      const uploaded = await Promise.all(files.map(f => sbUploadFile(task.id, f)));
      const newFiles = [...(task.files || []), ...uploaded];
      await sbUpdateTask(task.id, { files: newFiles });
      syncProject({ ...project, procedures: project.procedures.map(p => p.id === procId ? { ...p, tasks: p.tasks.map(t => t.id === task.id ? { ...t, files: newFiles } : t) } : p) });
      notify(`📎 ${files.length}개 파일이 첨부되었습니다.`); return newFiles;
    } catch (e) {
      // Supabase Storage 버킷 미설정 등 업로드 실패 — blob URL 폴백 없이 에러 노출
      notify("파일 업로드 실패: Supabase Storage 'task-files' 버킷 설정을 확인해주세요. (" + e.message + ")", "err");
      return task.files || [];
    }
  };

  // 세션 복원 중 (초기 로딩) — screen이 "loading"이거나 loading=true이면 항상 로딩 화면
  if (screen === "loading" || (loading && screen !== "login")) return (
    <>
      <GlobalStyle dark={dark} />
      <div style={{ minHeight: "100vh", background: T.bg, display:"flex", alignItems:"center", justifyContent: "center", fontFamily: "'Pretendard','Apple SD Gothic Neo',sans-serif" }}>
        <div style={{ textAlign: "center" }}>
          <img src={LOGO_URL} alt="Workend" style={{ width:44, height:44, objectFit:"contain", margin:"0 auto 16px", display:"block" }} />
          <p style={{ color: T.textSub, fontSize: 14, fontWeight: 600 }}>Workend</p>
          <p style={{ color: T.textMuted, fontSize: 12, marginTop: 6 }}>{screen === "loading" ? "세션 복원 중..." : "로딩 중..."}</p>
        </div>
      </div>
    </>
  );
  if (screen === "creating") return (
    <div style={{ minHeight: "100vh", background: T.bg, display:"flex", alignItems:"center", justifyContent: "center", fontFamily: "'Pretendard','Apple SD Gothic Neo',sans-serif" }}>
      <div style={{ textAlign: "center", padding: 40 }}>
        <img src={LOGO_URL} alt="Workend" style={{ width:60, height:60, objectFit:"contain", margin:"0 auto 20px", display:"block", animation:"pulse 1.5s ease-in-out infinite" }} />
        <h2 style={{ color: T.text, fontSize: 20, fontWeight: 800, marginBottom: 8 }}>프로젝트 생성 중...</h2>
        <p style={{ color: T.textSub, fontSize: 13, marginBottom: 4 }}>팀장이 프로젝트를 생성하고 있습니다.</p>
        <p style={{ ...SS.t12, color:T.textMuted }}>잠시 후 자동으로 프로젝트에 참가됩니다.</p>
        <div style={{ marginTop: 24, display: "flex", gap: 8, justifyContent: "center" }}>
          {[0,1,2].map(i => (
            <div key={i} style={{ width: 8, height: 8, borderRadius: "50%", background: T.accent, animation: `bounce 1s ease-in-out ${i*0.2}s infinite` }} />
          ))}
        </div>
        {/* 안전 탈출 버튼 — 30초 후 표시 or Realtime 실패 시 */}
        <CreatingTimeout
          T={T}
          onProjectFound={async () => {
            // 5초마다 자동 폴링 — 프로젝트가 생성됐으면 자동 이동
            const aid = currentAccountRef.current?.id;
            if (!aid) return;
            const projs = await sbGetMyProjects(aid).catch(() => []);
            if (!projs.length) return;
            setProjects(projs);
            // 가장 최근 프로젝트 (내가 멤버인 것 중 최신)
            const newest = [...projs].sort((a,b) => new Date(b.created_at||0) - new Date(a.created_at||0))[0];
            if (newest) { unsubscribeRealtimeDraft(); goProject(newest); }
          }}
          onEscape={() => {
            unsubscribeRealtimeDraft();
            const aid = currentAccountRef.current?.id;
            if (aid) {
              sbGetMyProjects(aid).then(projs => {
                setProjects(projs); setScreen("projects");
              }).catch(() => setScreen("projects"));
            } else { setScreen("projects"); }
          }}
        />
      </div>
    </div>
  );
  if (screen === "share") return <><GlobalStyle dark={dark} /><ProfessorShareView T={T} token={shareView?.token || ""} /></>;
  if (screen === "globalTimetable") return (
    <><GlobalStyle dark={dark} />
    <GlobalTimetableScreen T={T} currentAccount={currentAccount} lang={lang}
      notify={notify} onBack={()=>setScreen("projects")} /></>
  );
  if (screen === "profile") return (
    <><GlobalStyle dark={dark} />
    <ProfileScreen T={T} currentAccount={currentAccount} lang={lang} setLang={(l)=>{setLang(l); try{localStorage.setItem("workend_lang",l);}catch{}}} t={t}
      onUpdateProfile={handleUpdateProfile} notify={notify}
      onBack={()=>setScreen(currentAccount?.account_type==="professor"?"projects":"projects")} /></>
  );
  if (screen === "login") return <><GlobalStyle dark={dark} /><LoginScreen T={T} dark={dark} setDark={setDark} onLogin={handleLogin} onSignup={handleSignup} globalLoading={loading} onGoogleLoading={setLoading} lang={lang} setLang={setLang} t={t} /></>;
  if (screen === "onboard") return (
    <OnboardScreen T={T} step={onStep} data={onData} setData={updater => {
      setOnData(prev => {
        const next = typeof updater === "function" ? updater(prev) : updater;
        // Realtime draft DB 동기화 — debounce 1.5초 (타이핑마다 DB 호출 방지)
        if (realtimeDraftId) {
          if (draftSyncTimerRef.current) clearTimeout(draftSyncTimerRef.current);
          draftSyncTimerRef.current = setTimeout(() => {
            sbUpdateDraftData(realtimeDraftId, next).catch(() => {});
          }, 1500);
        }
        return next;
      });
    }} loginName={loginName} loading={isCreating}
      realtimeDraftCode={realtimeDraftCode}
      realtimeDraftId={realtimeDraftId}
      draftParticipants={draftParticipants}
      isOwnerDraft={isOwnerDraft}
      onCreateRealtimeDraft={handleCreateRealtimeDraft}
      onJoinRealtimeDraft={handleJoinRealtimeDraft}
      onGoHome={() => {
        if (onData.projectName || onData.members?.length) upsertDraft(activeDraftId, { ...onData, lastStep: onStep });
        unsubscribeRealtimeDraft();
        setScreen("projects");
      }}
      onNext={() => {
        if (onStep < 4) { setOnStep(s => s + 1); setOnData(d => ({ ...d, lastStep: onStep + 1 })); return; }
        // #4: 팀원은 직접 생성 안 함 — 팀장이 생성할 때까지 대기
        if (realtimeDraftId && !isOwnerDraft) {
          notify("팀장이 프로젝트를 생성할 때 자동으로 참가됩니다. 잠시 기다려주세요! ⏳");
          return;
        }
        if (!isCreating) handleCreateProject(onData);
      }}
      onBack={() => {
        if (onStep === 0) {
          if (onData.projectName || onData.members?.length) upsertDraft(activeDraftId, { ...onData, lastStep: 0 });
          unsubscribeRealtimeDraft();
          setScreen("projects");
        } else setOnStep(s => s - 1);
      }} />
  );
  if (screen === "project" && active) return (
    <><GlobalStyle dark={dark} /><ProjectScreen T={T} dark={dark} setDark={setDark}
      project={active} tab={tab} setTab={setTab}
      loginName={loginName} currentAccount={currentAccount}
      notifications={notifications} onClearNotif={clearNotifs} onAddNotif={addNotif}
      onUpdate={updateProject}
      onUpdateProject={updates => handleUpdateProject(active.id, updates)}
      onDeleteProject={() => handleDeleteProject(active.id)}
      onRegenCode={() => handleRegenCode(active.id)}
      onTaskChange={(procId, taskId, ch) => handleTaskChange(active, procId, taskId, ch)}
      onAddTask={(procId, title, memberId, startDate, deadline) => handleAddTask(active, procId, title, memberId, startDate, deadline)}
      onDeleteTask={(procId, taskId) => handleDeleteTask(active, procId, taskId)}
      onAddProcedure={name => handleAddProcedure(active, name)}
      onUpdateProcedure={(procId, upd) => handleUpdateProcedure(active, procId, upd)}
      onDeleteProcedure={procId => handleDeleteProcedure(active, procId)}
      onReorderProcedures={procs => handleReorderProcedures(active, procs)}
      onFileUpload={(procId, task, files) => handleFileUpload(active, procId, task, files)}
      notify={notify} onBack={() => setScreen("projects")}
      onGoHome={() => setScreen("projects")}
      projects={projects}
      sideCollapsed={sideCollapsed} onSideCollapse={setSideCollapsed} /></>
  );
  // ── 교수 계정은 전용 화면으로 라우팅
  if (currentAccount?.account_type === "professor") return (
    <><GlobalStyle dark={dark} />
    <ProfessorScreen T={T} dark={dark} setDark={setDark}
      projects={advisorProjects} loginName={loginName} currentAccount={currentAccount}
      notify={notify} notifications={notifications} onClearNotif={clearNotifs} onAddNotif={addNotif}
      sideCollapsed={sideCollapsed} onSideCollapse={setSideCollapsed}
      onLogout={handleLogout}
      onRefresh={async () => {
        const ap = await sbGetAdvisorProjects(currentAccount.id).catch(()=>[]);
        setAdvisorProjects(ap);
      }}
      onRealtimeSubscribe={() => {
        // 교수 계정: projects + professor_folders 테이블 변경 시 자동 재조회
        const ch = supabase.channel("advisor-projects-" + currentAccount.id)
          .on("postgres_changes", { event: "*", schema: "public", table: "projects" }, async () => {
            const ap = await sbGetAdvisorProjects(currentAccount.id).catch(()=>[]);
            setAdvisorProjects(ap);
          })
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "professor_folders",
              filter: `professor_account_id=eq.${currentAccount.id}` }, async () => {
            // 학생이 새 과목 폴더를 만들었을 때 교수 화면 즉시 반영
            const ap = await sbGetAdvisorProjects(currentAccount.id).catch(()=>[]);
            setAdvisorProjects(ap);
          })
          .subscribe();
        return () => supabase.removeChannel(ch);
      }} /></>
  );
  return (
    <><GlobalStyle dark={dark} /><ProjectsScreen T={T} dark={dark} setDark={setDark}
      projects={projects} loginName={loginName} currentAccount={currentAccount}
      toast={toast} notify={notify} notifications={notifications} onClearNotif={clearNotifs} onAddNotif={addNotif}
      sideCollapsed={sideCollapsed} onSideCollapse={setSideCollapsed}
      drafts={drafts} onDeleteDraft={deleteDraft}
      onOpen={p => { goProject(p); }}
      onNew={() => { setOnData({}); setOnStep(0); setActiveDraftId(null); setIsOwnerDraft(true); setScreen("onboard"); }}
      onResumeDraft={draft => {
        setOnData(draft.data);
        const d = draft.data || {};
        let resumeStep = 0;
        // step 0=팀원(OStep2), 1=이름/날짜(OStep1), 2=대주제(OStep3), 3=절차(OStep4), 4=역할(OStep5)
        if (d.lastStep !== undefined) {
          resumeStep = d.lastStep; // 명시적 저장값 최우선
        } else if (d.procedures?.length > 0) {
          resumeStep = 3;
        } else if (d.topic) {
          resumeStep = 2;
        } else if (d.projectName) {
          resumeStep = 1;
        } else {
          resumeStep = 0;
        }
        setOnStep(resumeStep);
        // 팀원으로 참여한 초안 여부 확인
        const isMemberDraft = !!draft.data?._realtimeDraftId && !draft.data?._isOwner;
        setActiveDraftId(draft.id); setIsOwnerDraft(!isMemberDraft); setScreen("onboard");
      }}
      onDelete={handleDeleteProject}
      onJoinByCode={handleJoinByCode}
      onJoinRealtimeDraft={async (code) => {
        setOnData({}); setOnStep(0); setActiveDraftId(null); setIsOwnerDraft(false);
        setScreen("onboard");
        setTimeout(() => handleJoinRealtimeDraft(code), 300);
      }}
      onLogout={handleLogout}
      onGoHome={() => setScreen("projects")}
      onOpenProfile={() => setScreen("profile")}
      onGlobalTimetable={() => setScreen("globalTimetable")}
      onNewFolder={() => {}}
      lang={lang} setLang={(l)=>{setLang(l);try{localStorage.setItem("workend_lang",l);}catch{}}} /></>
  );
}

// ─── SHARED COMPONENTS ───────────────────────────────────
const Toast = ({ T, toast }) => (
  <div aria-live="polite" aria-atomic="true"
    style={{ position:"fixed", top:20, right:20, zIndex:9999, pointerEvents:"none" }}>
    {toast && (
      <div role="alert" style={{
        padding:"11px 18px", borderRadius:10, fontSize:13, fontWeight:600,
        background: toast.type==="ok" ? (T===DARK?"#0a1a0a":"#f0fdf4") : (T===DARK?"#1a0a0a":"#fef2f2"),
        border: `1px solid ${toast.type==="ok" ? "#10b98155" : "#ef444455"}`,
        color: toast.type==="ok" ? "#10b981" : "#ef4444",
        boxShadow:"0 8px 32px rgba(0,0,0,.25)",
        pointerEvents:"auto",
      }}>{toast.msg}</div>
    )}
  </div>
);

const SideItem = ({ T, icon, label, active, onClick }) => (
  <div onClick={onClick} style={{
    display:"flex", alignItems:"center", gap: 10,
    padding: "8px 12px", borderRadius: 8, cursor: "pointer", marginBottom: 2,
    background: active ? `${T.accent}18` : "transparent",
    border: active ? `1px solid ${T.accent}33` : "1px solid transparent",
    transition: "all .15s",
  }}>
    <span style={{ fontSize: 14 }}>{icon}</span>
    <span style={{ color: active ? T.accent : T.textSub, fontSize: 13, fontWeight: active ? 700 : 400 }}>{label}</span>
  </div>
);
const ThemeToggle = ({ T, dark, setDark }) => (
  <button onClick={() => setDark(d => !d)} style={{
    width: 32, height: 32, borderRadius: 8, background: T.surfaceHover,
    border: `1px solid ${T.border2}`, cursor: "pointer",
    display:"flex", alignItems:"center", justifyContent: "center", color: T.textSub,
  }}>
    <SVG d={dark ? I.sun : I.moon} size={14} />
  </button>
);
const Inp = ({ T, value, onChange, placeholder, type = "text", style = {}, ...rest }) => (
  <input type={type} value={value} onChange={onChange} placeholder={placeholder}
    style={{ width: "100%", padding: "10px 14px", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 8, color: T.text, fontSize: 13, outline: "none", boxSizing: "border-box", fontFamily: "inherit", ...style }}
    {...rest} />
);

// ─── TASK DETAIL MODAL (파일+노트+댓글+데드라인) ───────────────────
function TaskDetailModal({ T, task, members, onClose, onChange, onFileUpload, loginName, readOnly = false }) {
  // 접근성: 모달 마운트 시 첫 포커스 요소로 이동, ESC 키 닫기, 포커스 트랩
  const modalRef = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    const focusable = modalRef.current?.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    if (focusable?.length) focusable[0].focus();
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && focusable?.length) {
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => { document.removeEventListener("keydown", handleKey); prev?.focus(); };
  }, [onClose]);
  const [noteVal, setNoteVal]       = useState(task.note || "");
  const [commentVal, setCommentVal] = useState("");
  const [replyTo, setReplyTo]       = useState(null);
  const [editTitle, setEditTitle]   = useState(false);
  const [titleVal, setTitleVal]     = useState(task.title);
  const defaultDeadline = (() => { const d = new Date(); d.setMonth(d.getMonth()+1); return d.toISOString().slice(0,10); })();
  const defaultStartDate = new Date().toISOString().slice(0,10);
  const [startDate, setStartDate]   = useState(task.startDate || "");
  const [deadline, setDeadline]     = useState(task.deadline || "");
  const [memberId, setMemberId]     = useState(task.memberId || "");
  const [status, setStatus]         = useState(task.status || "todo");
  const [weight, setWeight]         = useState(task.weight || "보조");
  const fileInputRef = useRef();

  // ── 지원 요청 팝업 상태
  const [showHelpRequest, setShowHelpRequest] = useState(false);
  const [helpMsg, setHelpMsg]                 = useState("");
  // 지원 요청 전송 — helpers 배열에 기록 (task.helpers: [{memberId, memberName, requesterId, requesterName, msg, done, doneAt}])
  const sendHelpRequest = () => {
    if (!onChange) return;
    const newHelper = {
      id: uid(),
      requesterId: members.find(m => m.name === loginName)?.id || loginName,
      requesterName: loginName,
      taskId: task.id,
      taskTitle: task.title,
      msg: helpMsg.trim() || "지원이 필요합니다.",
      to: "all",       // 모든 팀원
      done: false,
      createdAt: new Date().toLocaleString("ko-KR"),
    };
    onChange({ helpers: [...(task.helpers || []), newHelper] });
    setHelpMsg(""); setShowHelpRequest(false);
  };

  const WEIGHT_OPTS = [
    { value:"핵심", label:"핵심", color:"#ef4444", mult:1.4 },
    { value:"주요", label:"주요", color:"#f59e0b", mult:1.2 },
    { value:"보조", label:"보조", color:"#3b82f6", mult:0.8 },
    { value:"단순", label:"단순", color:"#94a3b8", mult:0.6 },
  ];
  const saveNote = () => { if (onChange) onChange({ note: noteVal }); };
  const saveDeadline = (v) => { setDeadline(v); if (onChange) onChange({ deadline: v }); };
  const saveStartDate = (v) => { setStartDate(v); if (onChange) onChange({ startDate: v }); };
  const saveMember = (v) => { setMemberId(v); const m = members.find(x => x.id === v); if (onChange) onChange({ memberId: v, memberName: m?.name || "미할당" }); };
  // 상태·노트·파일·댓글은 readOnly와 무관하게 항상 수정 가능
  const cycleStatus = () => { if (!onChange) return; const order = ["todo","doing","done"]; const next = order[(order.indexOf(status)+1)%3]; setStatus(next); onChange({ status: next }); };
  const addComment = () => {
    if (!commentVal.trim() || !onChange) return;
    const newC = { id: uid(), author: loginName, text: commentVal.trim(), createdAt: new Date().toLocaleString("ko-KR"), replyTo: replyTo ? { id: replyTo.id, author: replyTo.author } : null };
    onChange({ comments: [...(task.comments || []), newC] });
    setCommentVal(""); setReplyTo(null);
  };
  const deleteComment = (id) => { if (onChange) onChange({ comments: (task.comments || []).filter(c => c.id !== id) }); };
  const handleFiles = e => { const fs = Array.from(e.target.files); if (fs.length && onFileUpload) { onFileUpload(fs); e.target.value = ""; } };

  return (
    <div onClick={onClose} style={{ position:"fixed", inset:0, zIndex:1000, background:"rgba(0,0,0,0.6)", display:"flex", alignItems:"center", justifyContent:"center", padding:24 }}>
      <div onClick={e => e.stopPropagation()} style={{ width: "100%", maxWidth: 680, maxHeight: "90vh", overflowY: "auto", background: T.surface, borderRadius: 20, border: `1px solid ${T.border}`, boxShadow: "0 24px 80px rgba(0,0,0,0.4)" }}>
        {/* 헤더 */}
        <div style={{ padding: "20px 24px 16px", borderBottom: `1px solid ${T.border}` }}>
          {readOnly && (
            <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:10, padding:"5px 10px", background:`${T.warn}12`, border:`1px solid ${T.warn}33`, borderRadius:8 }}>
              <span style={{ fontSize:12 }}>🔒</span>
              <span style={{ color:T.warn, fontSize:11, fontWeight:700 }}>담당자·날짜는 팀장이 수정 허용 시 편집 가능합니다</span>
            </div>
          )}
          <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 14 }}>
            <button onClick={cycleStatus} style={{ flexShrink: 0, width: 22, height: 22, borderRadius: 6, border: `2px solid ${SC[status]}`, background: status === "done" ? SC[status] : "transparent", cursor: "pointer", display:"flex", alignItems:"center", justifyContent: "center", marginTop: 3 }}>
              {status === "done" && <SVG d={I.check} size={11} style={{ color: "#fff" }} />}
            </button>
            {editTitle ? (
              <input autoFocus value={titleVal} onChange={e => setTitleVal(e.target.value)}
                onBlur={() => { if (onChange) onChange({ title: titleVal }); setEditTitle(false); }}
                onKeyDown={e => e.key === "Enter" && e.currentTarget.blur()}
                style={{ flex: 1, fontSize: 18, fontWeight: 700, color: T.text, background: "transparent", border: "none", borderBottom: `2px solid ${T.accent}`, outline: "none", fontFamily: "inherit" }} />
            ) : (
              <h2 onClick={() => setEditTitle(true)} style={{ flex: 1, fontSize: 18, fontWeight: 700, color: T.text, cursor: "text", textDecoration: status === "done" ? "line-through" : "none" }}>{task.title}</h2>
            )}
            <button onClick={onClose} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", fontSize: 20, lineHeight: 1 }}>×</button>
          </div>
          {/* 메타 정보 row */}
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            {/* 담당자 — readOnly면 잠금 */}
            <div>
              <label style={{ display:"block", color:T.textMuted, fontSize:10, fontWeight:700, marginBottom:4, textTransform:"uppercase" }}>담당자 {readOnly && "🔒"}</label>
              <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                <select value={memberId} onChange={e => saveMember(e.target.value)} disabled={readOnly}
                  style={{ padding: "6px 10px", background: readOnly ? T.surface : T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 7, color: T.text, fontSize: 12, outline: "none", fontFamily: "inherit", cursor: readOnly ? "default" : "pointer", opacity: readOnly ? 0.65 : 1 }}>
                  <option value="">미할당</option>
                  {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
                {/* 담당자 역할 뱃지 */}
                {memberId && (() => {
                  const member = members.find(m => m.id === memberId);
                  const mr = member?.memberRoles || {};
                  const role = mr.lead?.name || mr.support1?.name || mr.support2?.name;
                  const isLead = !!mr.lead;
                  if (!role) return null;
                  return (
                    <span style={{ fontSize:10, padding:"2px 7px", borderRadius:100, background:isLead?`${T.accent}18`:`${T.success}12`, color:isLead?T.accent:T.success, fontWeight:700, border:`1px solid ${isLead?T.accent:T.success}33` }}>
                      {isLead?"리드":"서포트"} · {role}
                    </span>
                  );
                })()}
              </div>
            </div>
            {/* 상태 */}
            <div>
              <label style={{ display:"block", color:T.textMuted, fontSize:10, fontWeight:700, marginBottom:4, textTransform:"uppercase" }}>상태</label>
              <button onClick={cycleStatus} style={{ padding: "6px 12px", borderRadius: 7, border: `1px solid ${SC[status]}44`, background: `${SC[status]}18`, color: SC[status], fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                {ST[status]}
              </button>
            </div>
            {/* 시작일 — readOnly면 잠금 */}
            <div>
              <label style={{ display:"block", color:T.textMuted, fontSize:10, fontWeight:700, marginBottom:4, textTransform:"uppercase" }}>시작일 {readOnly && "🔒"}</label>
              <input type="date" value={startDate} onChange={e => !readOnly && saveStartDate(e.target.value)} disabled={readOnly}
                style={{ padding: "6px 10px", background: readOnly ? T.surface : T.surfaceHover, border: `1px solid ${startDate ? T.success : T.border2}`, borderRadius: 7, color: startDate ? T.success : T.textSub, fontSize: 12, outline: "none", fontFamily: "inherit", cursor: readOnly ? "default" : "pointer", opacity: readOnly ? 0.65 : 1 }} />
              {!startDate && !readOnly && <p style={{ color: T.textMuted, fontSize: 9, marginTop: 2 }}>미설정 (기본: 오늘)</p>}
            </div>
            {/* 마감일 — readOnly면 잠금 */}
            <div>
              <label style={{ display:"block", color:T.textMuted, fontSize:10, fontWeight:700, marginBottom:4, textTransform:"uppercase" }}>마감일 {readOnly && "🔒"}</label>
              <input type="date" value={deadline} onChange={e => !readOnly && saveDeadline(e.target.value)} disabled={readOnly}
                style={{ padding: "6px 10px", background: readOnly ? T.surface : T.surfaceHover, border: `1px solid ${deadline ? T.accent : T.border2}`, borderRadius: 7, color: deadline ? T.accent : T.textSub, fontSize: 12, outline: "none", fontFamily: "inherit", cursor: readOnly ? "default" : "pointer", opacity: readOnly ? 0.65 : 1 }} />
              {!deadline && !readOnly && <p style={{ color: T.textMuted, fontSize: 9, marginTop: 2 }}>미설정 (기본: +1달)</p>}
            </div>
            {/* 업무 가중치 */}
            <div>
              <label style={{ display:"block", color:T.textMuted, fontSize:10, fontWeight:700, marginBottom:4, textTransform:"uppercase" }}>업무 중요도</label>
              <div style={{ display:"flex", gap:4 }}>
                {WEIGHT_OPTS.map(w => (
                  <button key={w.value} aria-label={`업무 중요도 ${w.value} (배율 ×${w.mult})`} aria-pressed={weight===w.value} onClick={() => { setWeight(w.value); if (onChange) onChange({ weight: w.value }); }}
                    style={{ padding:"5px 9px", borderRadius:6, border:`1.5px solid ${weight===w.value?w.color:T.border2}`, background:weight===w.value?`${w.color}18`:"transparent", color:weight===w.value?w.color:T.textMuted, fontSize:11, fontWeight:weight===w.value?700:400, cursor:"pointer", fontFamily:"inherit" }}>
                    {w.label}
                  </button>
                ))}
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:8, marginTop:4 }}>
                <p style={{ color:T.textMuted, fontSize:9 }}>점수 배율: ×{WEIGHT_OPTS.find(w=>w.value===weight)?.mult}</p>
                {/* 담당자 리드/서포트 역할 표시 */}
                {memberId && (() => {
                  const member = members.find(m => m.id === memberId);
                  const mr = member?.memberRoles || {};
                  const isLead = !!mr.lead;
                  const roleName = mr.lead?.name || mr.support1?.name || mr.support2?.name;
                  if (!roleName) return null;
                  return (
                    <span style={{ fontSize:9, padding:"2px 7px", borderRadius:100, background:isLead?`${T.accent}18`:`${T.success}15`, color:isLead?T.accent:T.success, fontWeight:700, border:`1px solid ${isLead?T.accent:T.success}33` }}>
                      {isLead?"🌟 리드":"🤝 서포트"} · {roleName}
                    </span>
                  );
                })()}
              </div>
            </div>
            {/* 재작업 횟수 표시 */}
            {(task.reworkCount || 0) > 0 && (
              <div>
                <label style={{ display:"block", color:T.textMuted, fontSize:10, fontWeight:700, marginBottom:4, textTransform:"uppercase" }}>재작업</label>
                <span style={{ padding:"5px 10px", borderRadius:7, background:`${T.danger}12`, border:`1px solid ${T.danger}33`, color:T.danger, fontSize:11, fontWeight:700 }}>
                  ⚠ {task.reworkCount}회
                </span>
              </div>
            )}
          </div>
        </div>

        <div style={{ padding: "20px 24px", display:"flex", flexDirection:"column", gap: 22 }}>
          {/* 노트 — 항상 수정 가능 */}
          <div>
            <label style={{ display: "block", color: T.textSub, fontSize: 12, fontWeight: 700, marginBottom: 8 }}>📝 작업 노트</label>
            <textarea value={noteVal} onChange={e => setNoteVal(e.target.value)} onBlur={saveNote}
              placeholder="이 작업에 대한 메모를 남겨주세요..."
              style={{ width: "100%", minHeight: 100, padding: "12px 14px", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 10, color: T.text, fontSize: 13, outline: "none", resize: "vertical", fontFamily: "inherit", lineHeight: 1.6, boxSizing: "border-box" }} />
          </div>

          {/* 지원 요청 버튼 — 내 작업 탭에서 접근 시 */}
          {!readOnly && (
            <div style={{ marginBottom:16 }}>
              <button onClick={()=>setShowHelpRequest(true)}
                style={{ display:"flex", alignItems:"center", gap:7, padding:"9px 18px", background:`${T.warn}12`, border:`1px solid ${T.warn}55`, borderRadius:9, color:T.warn, fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
                🤝 지원 요청
              </button>
            </div>
          )}

          {/* 파일 — 항상 수정 가능 */}
          <div>
            <div style={{ display:"flex", alignItems:"center", justifyContent: "space-between", marginBottom: 8 }}>
              <label style={{ color: T.textSub, fontSize: 12, fontWeight: 700 }}>📎 첨부 파일 ({(task.files || []).length})</label>
              <button aria-label="파일 첨부" onClick={() => fileInputRef.current?.click()} style={{ display:"flex", alignItems:"center", gap: 5, padding: "5px 12px", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 7, color: T.textSub, fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>
                <SVG d={I.upload} size={11} /> 파일 추가
              </button>
              <input ref={fileInputRef} type="file" multiple style={{ display: "none" }} onChange={handleFiles} />
            </div>
            {(task.files || []).length === 0 ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={e => { e.preventDefault(); e.currentTarget.style.borderColor = T.accent; e.currentTarget.style.background = `${T.accent}08`; }}
                onDragLeave={e => { e.currentTarget.style.borderColor = T.border2; e.currentTarget.style.background = T.surfaceHover; }}
                onDrop={e => { e.preventDefault(); e.currentTarget.style.borderColor = T.border2; e.currentTarget.style.background = T.surfaceHover; const fs = Array.from(e.dataTransfer.files); if (fs.length && onFileUpload) onFileUpload(fs); }}
                style={{ padding: "22px 16px", background: T.surfaceHover, border: `2px dashed ${T.border2}`, borderRadius: 10, textAlign: "center", cursor: "pointer", color: T.textMuted, fontSize: 12, transition: "all .15s" }}>
                <div style={{ fontSize: 24, marginBottom: 6 }}>📎</div>
                <p style={{ fontWeight: 600, marginBottom: 2 }}>파일을 드래그하거나 클릭하여 업로드</p>
                <p style={{ fontSize: 10 }}>이미지, PDF, 문서 등 모든 파일 지원</p>
              </div>
            ) : (
              <div style={{ display:"flex", flexDirection:"column", gap: 6 }}>
                {(task.files || []).map(f => {
                  const isImage   = f.type?.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg)$/i.test(f.name);
                  const isPdf     = f.type?.includes("pdf") || /\.pdf$/i.test(f.name);
                  const isInline  = f.storageType === "inline" || f.url?.startsWith("data:");
                  const isExpired = !isInline && f.url?.startsWith("blob:");
                  const emoji = isImage ? "🖼️" : isPdf ? "📄" : f.name?.match(/\.(xlsx|xls)$/i) ? "📊" : f.name?.match(/\.(doc|docx)$/i) ? "📝" : "📎";

                  // 열기: inline은 새탭, Storage URL은 window.open
                  const handleOpen = () => {
                    if (isExpired) { alert("이 파일의 링크가 만료되었습니다. 파일을 다시 업로드해주세요."); return; }
                    if (isInline) {
                      const w = window.open();
                      if (w) { w.document.write(`<img src="${f.url}" style="max-width:100%">`) ; }
                      else { window.open(f.url, "_blank"); }
                      return;
                    }
                    window.open(f.url, "_blank", "noopener,noreferrer");
                  };

                  // 다운로드
                  const handleDownload = async () => {
                    if (isExpired) { alert("이 파일의 링크가 만료되었습니다. 파일을 다시 업로드해주세요."); return; }
                    try {
                      const a = document.createElement("a");
                      a.href = f.url;
                      a.download = f.name;
                      document.body.appendChild(a); a.click();
                      document.body.removeChild(a);
                    } catch {
                      window.open(f.url, "_blank");
                    }
                  };

                  return (
                    <div key={f.id} style={{ borderRadius: 8, border: `1px solid ${isExpired ? T.danger+"55" : T.border}`, overflow: "hidden", background: isExpired ? `${T.danger}08` : T.surfaceHover }}>
                      {/* 이미지 인라인 미리보기 */}
                      {isImage && !isExpired && (
                        <div onClick={handleOpen} style={{ cursor: "pointer", background: "#000", maxHeight: 180, overflow: "hidden", display:"flex", alignItems:"center", justifyContent: "center" }}>
                          <img src={f.url} alt={f.name} style={{ maxWidth: "100%", maxHeight: 180, objectFit: "contain", display: "block" }}
                            onError={e => { e.currentTarget.parentElement.style.display = "none"; }} />
                        </div>
                      )}
                      <div style={{ display:"flex", alignItems:"center", gap: 10, padding: "8px 12px" }}>
                        <span style={{ fontSize: 16 }}>{isExpired ? "⚠️" : emoji}</span>
                        <div style={{ flex:1, minWidth:0 }}>
                          <p style={{ color: isExpired ? T.danger : T.text, fontSize: 12, fontWeight: 600, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{f.name}</p>
                          <p style={{ ...SS.t10, color:T.textMuted }}>
                            {isExpired ? "링크 만료 — 재업로드 필요"
                              : `${((f.size || 0) / 1024).toFixed(1)}KB · ${f.uploadedAt}${isInline ? " · DB 저장" : ""}`}
                          </p>
                        </div>
                        {!isExpired && (
                          <>
                            <button onClick={handleOpen}
                              style={{ color: T.accent, fontSize: 11, padding: "3px 8px", background: `${T.accent}15`, borderRadius: 5, border: `1px solid ${T.accent}33`, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
                              {isImage ? "🔍 보기" : isPdf ? "📄 열기" : "🔗 열기"}
                            </button>
                            <button onClick={handleDownload}
                              style={{ color: T.textSub, fontSize: 11, padding: "3px 8px", background: T.surface, borderRadius: 5, border: `1px solid ${T.border2}`, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
                              ⬇ 저장
                            </button>
                          </>
                        )}
                        <button aria-label={`${f.name} 파일 삭제`} onClick={() => onChange && onChange({ files: (task.files || []).filter(x => x.id !== f.id) })}
                          style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", padding: 2, flexShrink: 0 }}
                          onMouseEnter={e => e.currentTarget.style.color = T.danger}
                          onMouseLeave={e => e.currentTarget.style.color = T.textMuted}>
                          <SVG d={I.x} size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ── 지원 요청 팝업 */}
          {showHelpRequest && (
            <div onClick={()=>setShowHelpRequest(false)} style={{ position:"fixed", inset:0, zIndex:3000, background:"rgba(0,0,0,.45)", display:"flex", alignItems:"center", justifyContent:"center" }}>
              <div onClick={e=>e.stopPropagation()} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:16, padding:28, width:400, boxShadow:"0 24px 60px rgba(0,0,0,.3)" }}>
                <h3 style={{ color:T.text, fontSize:15, fontWeight:800, marginBottom:4 }}>🤝 지원 요청 쪽지</h3>
                <p style={{ color:T.textMuted, fontSize:12, marginBottom:16 }}>모든 팀원에게 지원 요청 공지가 전송됩니다.</p>
                <div style={{ padding:"10px 14px", background:T.surfaceHover, borderRadius:8, marginBottom:14 }}>
                  <p style={{ color:T.textMuted, fontSize:11, marginBottom:2 }}>받는 사람</p>
                  <p style={{ color:T.text, fontSize:13, fontWeight:700 }}>모든 팀원</p>
                  <p style={{ color:T.textMuted, fontSize:11, marginTop:6, marginBottom:2 }}>작업 명</p>
                  <p style={{ color:T.accent, fontSize:13, fontWeight:700 }}>{task.title}</p>
                </div>
                <textarea value={helpMsg} onChange={e=>setHelpMsg(e.target.value)}
                  placeholder="지원 요청 사항을 자유롭게 작성하세요..."
                  rows={4}
                  style={{ width:"100%", padding:"10px 13px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8, color:T.text, fontSize:12, outline:"none", resize:"vertical", fontFamily:"inherit", boxSizing:"border-box", marginBottom:16 }} />
                <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
                  <button onClick={()=>setShowHelpRequest(false)} style={{ padding:"9px 18px", background:"none", border:`1px solid ${T.border2}`, borderRadius:8, color:T.textSub, fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>취소</button>
                  <button onClick={sendHelpRequest} style={{ padding:"9px 20px", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:8, color:"#fff", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>📤 전송</button>
                </div>
              </div>
            </div>
          )}

          {/* ── 지원 현황 */}
          {(task.helpers || []).length > 0 && (
            <div style={{ marginBottom:20 }}>
              <p style={{ color:T.textSub, fontSize:12, fontWeight:700, marginBottom:8 }}>🤝 지원 현황</p>
              {(task.helpers || []).map(h => (
                <div key={h.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"8px 12px", background:h.done?`${T.success}08`:`${T.warn}08`, border:`1px solid ${h.done?T.success:T.warn}33`, borderRadius:8, marginBottom:6 }}>
                  <span style={{ fontSize:14 }}>{h.done?"✅":"⏳"}</span>
                  <div style={{ flex:1 }}>
                    <p style={{ color:T.text, fontSize:12, fontWeight:600 }}>{h.msg}</p>
                    <p style={{ color:T.textMuted, fontSize:10 }}>{h.requesterName} 요청 · {h.createdAt}</p>
                  </div>
                  {!h.done && h.requesterName === loginName && (
                    <button onClick={()=>{
                      const updated = (task.helpers||[]).map(x=>x.id===h.id?{...x,done:true,doneAt:new Date().toLocaleString("ko-KR")}:x);
                      if (onChange) onChange({ helpers: updated });
                    }} style={{ padding:"3px 10px", background:`${T.accent}15`, border:`1px solid ${T.accent}44`, borderRadius:6, color:T.accent, fontSize:10, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
                      지원 진행 완료
                    </button>
                  )}
                  {!h.done && h.requesterName !== loginName && (
                    <span style={{ fontSize:10, color:T.warn, fontWeight:700 }}>지원 진행 중</span>
                  )}
                  {h.done && <span style={{ fontSize:10, color:T.success, fontWeight:700 }}>완료</span>}
                </div>
              ))}
            </div>
          )}

          {/* 댓글 — 항상 수정 가능 */}
          <div>
            <label style={{ display: "block", color: T.textSub, fontSize: 12, fontWeight: 700, marginBottom: 8 }}>💬 댓글 ({(task.comments || []).length})</label>
            <div style={{ display:"flex", flexDirection:"column", gap: 8, marginBottom: 10 }}>
              {(task.comments || []).filter(c => !c.replyTo).map(c => (
                <div key={c.id}>
                  <div style={{ padding: "10px 13px", background: T.surfaceHover, borderRadius: 10, border: `1px solid ${T.border}` }}>
                    <div style={{ display:"flex", alignItems:"center", justifyContent: "space-between", marginBottom: 5 }}>
                      <div style={{ display:"flex", alignItems:"center", gap: 7 }}>
                        <div style={{ width: 22, height: 22, borderRadius: "50%", background: T.accent, display:"flex", alignItems:"center", justifyContent: "center", color: "#fff", fontSize: 10, fontWeight: 700 }}>{c.author[0]}</div>
                        <span style={{ color: T.text, fontSize: 12, fontWeight: 700 }}>{c.author}</span>
                        <span style={{ ...SS.t10, color:T.textMuted }}>{c.createdAt}</span>
                      </div>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button onClick={() => setReplyTo(replyTo?.id === c.id ? null : { id: c.id, author: c.author })}
                          style={{ background: "none", border: "none", color: replyTo?.id === c.id ? T.accent : T.textMuted, cursor: "pointer", fontSize: 10, padding: "1px 5px", borderRadius: 4, fontFamily: "inherit" }}>
                          ↩ 답글
                        </button>
                        {c.author === loginName && (
                          <button onClick={() => deleteComment(c.id)} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", padding: 2 }} onMouseEnter={e => e.currentTarget.style.color = T.danger} onMouseLeave={e => e.currentTarget.style.color = T.textMuted}><SVG d={I.trash} size={11} /></button>
                        )}
                      </div>
                    </div>
                    <p style={{ color: T.text, fontSize: 12, lineHeight: 1.6 }}>{c.text}</p>
                    {/* 피드백 채택 버튼 — 작업 담당자가 타인 댓글에 채택 가능 */}
                    {c.author !== loginName && task.memberId && members.find(m=>m.id===task.memberId)?.name === loginName && (
                      <button onClick={() => {
                        const updated = (task.comments||[]).map(x => x.id===c.id ? {...x, adopted: !x.adopted} : x);
                        if (onChange) onChange({ comments: updated });
                      }} style={{ marginTop:5, padding:"2px 9px", borderRadius:100, border:`1px solid ${c.adopted?T.success:T.border2}`, background:c.adopted?`${T.success}15`:"transparent", color:c.adopted?T.success:T.textMuted, fontSize:10, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
                        {c.adopted ? "✅ 피드백 채택됨" : "👍 피드백 채택"}
                      </button>
                    )}
                    {c.adopted && c.author !== loginName && members.find(m=>m.id===task.memberId)?.name !== loginName && (
                      <span style={{ marginTop:5, display:"inline-block", padding:"2px 8px", borderRadius:100, background:`${T.success}12`, color:T.success, fontSize:10, fontWeight:700 }}>✅ 채택된 피드백</span>
                    )}
                  </div>
                  {(task.comments || []).filter(r => r.replyTo?.id === c.id).map(r => (
                    <div key={r.id} style={{ marginLeft: 24, marginTop: 4, padding: "8px 12px", background: `${T.accent}08`, borderRadius: 8, border: `1px solid ${T.accent}22` }}>
                      <div style={{ display:"flex", alignItems:"center", justifyContent: "space-between", marginBottom: 4 }}>
                        <div style={{ display:"flex", alignItems:"center", gap: 6 }}>
                          <div style={{ width: 18, height: 18, borderRadius: "50%", background: T.accentSub, display:"flex", alignItems:"center", justifyContent: "center", color: "#fff", fontSize: 9, fontWeight: 700 }}>{r.author[0]}</div>
                          <span style={{ color: T.text, fontSize: 11, fontWeight: 700 }}>{r.author}</span>
                          <span style={{ color: T.accent, fontSize: 9 }}>↩ {r.replyTo.author}</span>
                          <span style={{ color: T.textMuted, fontSize: 9 }}>{r.createdAt}</span>
                        </div>
                        {r.author === loginName && (
                          <button onClick={() => deleteComment(r.id)} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", padding: 2 }} onMouseEnter={e => e.currentTarget.style.color = T.danger} onMouseLeave={e => e.currentTarget.style.color = T.textMuted}><SVG d={I.trash} size={11} /></button>
                        )}
                      </div>
                      <p style={{ color: T.text, fontSize: 11, lineHeight: 1.5 }}>{r.text}</p>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            {replyTo && (
              <div style={{ padding: "4px 10px", background: `${T.accent}10`, borderRadius: 6, border: `1px solid ${T.accent}33`, marginBottom: 6, display:"flex", alignItems:"center", justifyContent: "space-between" }}>
                <span style={{ color: T.accent, fontSize: 11 }}>↩ <strong>{replyTo.author}</strong>에게 답글</span>
                <button onClick={() => setReplyTo(null)} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", fontSize: 14 }}>×</button>
              </div>
            )}
            <div style={{ display: "flex", gap: 8 }}>
              <input value={commentVal} onChange={e => setCommentVal(e.target.value)}
                onKeyDown={e => e.key === "Enter" && addComment()}
                placeholder={replyTo ? `${replyTo.author}에게 답글...` : "댓글 입력 후 Enter..."}
                style={{ flex: 1, padding: "9px 13px", background: T.surfaceHover, border: `1px solid ${replyTo ? T.accent : T.border2}`, borderRadius: 8, color: T.text, fontSize: 12, outline: "none", fontFamily: "inherit" }} />
              <button onClick={addComment} style={{ padding: "9px 16px", background: T.accent, border: "none", borderRadius: 8, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>작성</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <a href="#main-content" className="skip-link"
        style={{ position:"absolute", top:-40, left:0, background:"#534AB7", color:"#fff", padding:"8px 16px", zIndex:9999, borderRadius:"0 0 8px 0", fontSize:13, fontWeight:700, textDecoration:"none", transition:"top .1s" }}
        onFocus={e=>e.currentTarget.style.top="0"}
        onBlur={e=>e.currentTarget.style.top="-40px"}>
        본문 바로가기
      </a>
      <AppInner />
    </ErrorBoundary>
  );
}

// ─── LOGIN ───────────────────────────────────────────────
function LoginScreen({ T, dark, setDark, onLogin, onSignup, globalLoading = false, onGoogleLoading }) {
  // LoginScreen 상태 통합 (10개 → 1개 useReducer)
  const [lState, lSet] = useReducer((s,a) => ({...s,...a}), {
    mode:"login", loginId:"", loginPw:"",
    signupId:"", signupName:"", signupPw:"", signupPwC:"",
    idChecked:false, idAvail:null, googleLoading:false,
  });
  const { mode, loginId, loginPw, signupId, signupName,
          signupPw, signupPwC, idChecked, idAvail, googleLoading } = lState;
  const setMode         = v => lSet({ mode:v });
  const setLoginId      = v => lSet({ loginId:v });
  const setLoginPw      = v => lSet({ loginPw:v });
  const setSignupId     = v => lSet({ signupId:v });
  const setSignupName   = v => lSet({ signupName:v });
  const setSignupPw     = v => lSet({ signupPw:v });
  const setSignupPwC    = v => lSet({ signupPwC:v });
  const setIdChecked    = v => lSet({ idChecked:v });
  const setIdAvail      = v => lSet({ idAvail:v });
  const setGoogleLoading = v => lSet({ googleLoading:v });

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    if (onGoogleLoading) onGoogleLoading(true); // 앱 로딩 화면 표시
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.href.split("?")[0].split("#")[0],
          queryParams: { access_type: "offline", prompt: "consent" },
        },
      });
      if (error) throw error;
      // 리디렉션 전까지 로딩 상태 유지
    } catch (e) {
      alert("구글 로그인 실패: " + (e.message || "다시 시도해주세요."));
      setGoogleLoading(false);
      if (onGoogleLoading) onGoogleLoading(false);
    }
  };
  const [idChecking, setIdChecking] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const isDisabled = busy || globalLoading;

  const EYE_ON  = "M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19M1 1l22 22M10.73 10.73A3 3 0 0013.27 13.27";
  const EYE_OFF = "M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 9a3 3 0 100 6 3 3 0 000-6z";

  const inputStyle = { width: "100%", padding: "10px 14px", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 9, color: T.text, fontSize: 13, outline: "none", boxSizing: "border-box", fontFamily: "inherit", marginBottom: 10, transition: "border-color .2s" };
  const onFocus = e => e.target.style.borderColor = T.accent;
  const onBlur  = e => e.target.style.borderColor = T.border2;
  const Label = ({ children }) => <label style={{ display: "block", color: T.textSub, fontSize: 11, fontWeight: 700, marginBottom: 5, textTransform: "uppercase", letterSpacing: .5 }}>{children}</label>;

  const checkId = async () => {
    if (!signupId.trim()) { setErr("아이디를 입력해주세요."); return; }
    if (signupId.trim().length < 3) { setErr("아이디는 3자 이상이어야 합니다."); return; }
    setIdChecking(true); setErr("");
    try {
      const exists = await sbCheckUsernameExists(signupId.trim());
      setIdAvail(!exists); setIdChecked(true);
      if (exists) setErr("이미 사용 중인 아이디입니다.");
    } catch { setErr("중복 확인 중 오류가 발생했습니다."); }
    finally { setIdChecking(false); }
  };
  const onSignupIdChange = v => { setSignupId(v); setIdChecked(false); setIdAvail(null); setErr(""); };

  const goLogin = async () => {
    setErr("");
    if (!loginId.trim()) { setErr("아이디를 입력해주세요."); return; }
    if (!loginPw) { setErr("비밀번호를 입력해주세요."); return; }
    setBusy(true);
    try { await onLogin(loginId.trim(), loginPw); }
    catch (e) { setErr(e.message?.includes("Failed to fetch") ? "서버에 연결할 수 없습니다." : e.message || "아이디 또는 비밀번호가 올바르지 않습니다."); }
    finally { setBusy(false); }
  };
  const [accountType, setAccountType] = useState("student");
  const [signupStudentId, setSignupStudentId] = useState("");
  const [signupSchool, setSignupSchool] = useState("");
  const [signupDept, setSignupDept] = useState("");
  const goSignup = async () => {
    setErr("");
    if (!signupId.trim()) { setErr("아이디를 입력해주세요."); return; }
    if (!idChecked) { setErr("아이디 중복 확인을 해주세요."); return; }
    if (!idAvail) { setErr("이미 사용 중인 아이디입니다."); return; }
    if (!signupName.trim()) { setErr("이름을 입력해주세요."); return; }
    if (signupPw.length < 4) { setErr("비밀번호는 4자 이상이어야 합니다."); return; }
    if (signupPw !== signupPwC) { setErr("비밀번호가 일치하지 않습니다."); return; }
    setBusy(true);
    try { await onSignup(signupId.trim(), signupName.trim(), signupPw, accountType, signupStudentId.trim(), signupSchool.trim(), signupDept.trim()); }
    catch (e) { setErr(e.message || "회원가입 중 오류가 발생했습니다."); }
    finally { setBusy(false); }
  };
  const switchMode = m => { setMode(m); setErr(""); setLoginId(""); setLoginPw(""); setSignupId(""); setSignupName(""); setSignupPw(""); setSignupPwC(""); setIdChecked(false); setIdAvail(null); };

  return (
    <div style={{ minHeight: "100vh", background: T.bg, display:"flex", alignItems:"center", justifyContent: "center", fontFamily: "'Pretendard','Apple SD Gothic Neo',sans-serif" }}>
      <div style={{ position: "absolute", top: 20, right: 20 }}><ThemeToggle T={T} dark={dark} setDark={setDark} /></div>
      <div style={{ width: 420, padding: "44px 40px", background: T.surface, borderRadius: 24, border: `1px solid ${T.border}`, boxShadow: dark ? "0 32px 80px rgba(0,0,0,.6)" : "0 8px 48px rgba(0,0,0,.1)" }}>
        <img src={LOGO_URL} alt="Workend" style={{ width:52, height:52, objectFit:"contain", margin:"0 auto 18px", display:"block" }} />
        <h1 style={{ color: T.text, fontSize: 24, fontWeight: 800, textAlign: "center", marginBottom: 4 }}>Workend</h1>
        <p style={{ color: T.textSub, fontSize: 12, textAlign: "center", marginBottom: 28 }}>팀 프로젝트를 스마트하게 관리하세요</p>
        <div style={{ display: "flex", background: T.surfaceHover, borderRadius: 10, padding: 3, marginBottom: 24, border: `1px solid ${T.border}` }}>
          {[["login","로그인"],["signup","회원가입"]].map(([m, label]) => (
            <button key={m} onClick={() => switchMode(m)} style={{ flex: 1, padding: "8px 0", border: "none", borderRadius: 8, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 700, transition: "all .2s", background: mode === m ? T.surface : "transparent", color: mode === m ? T.text : T.textMuted, boxShadow: mode === m ? "0 1px 4px rgba(0,0,0,.12)" : "none" }}>{label}</button>
          ))}
        </div>
        {mode === "login" && (
          <>
            <Label>아이디</Label>
            <input value={loginId} onChange={e => { setLoginId(e.target.value); setErr(""); }} onKeyDown={e => e.key === "Enter" && goLogin()} onFocus={onFocus} onBlur={onBlur} placeholder="아이디 입력" style={inputStyle} />
            <Label>비밀번호</Label>
            <div style={{ position: "relative", marginBottom: 10 }}>
              <input id="login-pw" autoComplete="current-password" type={showPw ? "text" : "password"} value={loginPw} onChange={e => { setLoginPw(e.target.value); setErr(""); }} onKeyDown={e => e.key === "Enter" && goLogin()} onFocus={onFocus} onBlur={onBlur} placeholder="비밀번호 입력" aria-label="비밀번호" style={{ ...inputStyle, marginBottom: 0, paddingRight: 42 }} />
              <button onClick={() => setShowPw(v => !v)} style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: T.textMuted, cursor: "pointer", padding: 2 }}><SVG d={showPw ? EYE_ON : EYE_OFF} size={15} /></button>
            </div>
          </>
        )}
        {mode === "signup" && (
          <>
            {/* 계정 유형 선택 — 맨 위에 배치 */}
            <Label>계정 유형</Label>
            <div style={{ display:"flex", gap:8, marginBottom:14 }}>
              {[["student","🎓 학생","팀 프로젝트 참여 및 관리"],["professor","👨‍🏫 교수","학생 프로젝트 열람 및 평가"]].map(([type,label,desc])=>(
                <button key={type} onClick={()=>setAccountType(type)}
                  style={{ flex:1, padding:"10px 8px", borderRadius:9, border:`2px solid ${accountType===type?T.accent:T.border2}`, background:accountType===type?`${T.accent}10`:"transparent", cursor:"pointer", fontFamily:"inherit", transition:"all .2s", textAlign:"left" }}>
                  <div style={{ fontSize:13, fontWeight:700, color:accountType===type?T.accent:T.text, marginBottom:2 }}>{label}</div>
                  <div style={{ ...SS.t10, color:T.textMuted }}>{desc}</div>
                </button>
              ))}
            </div>
            <Label>아이디</Label>
            <div style={{ display: "flex", gap: 7, marginBottom: 10 }}>
              <input value={signupId} onChange={e => onSignupIdChange(e.target.value)} onKeyDown={e => e.key === "Enter" && checkId()} onFocus={onFocus} onBlur={onBlur} placeholder="영문/숫자 3자 이상" style={{ ...inputStyle, marginBottom: 0, flex: 1, borderColor: idChecked ? (idAvail ? T.success : T.danger) : T.border2 }} />
              <button onClick={checkId} disabled={idChecking} style={{ padding: "10px 14px", background: idChecked && idAvail ? T.success : T.accent, border: "none", borderRadius: 9, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap", flexShrink: 0 }}>{idChecking ? "확인 중..." : idChecked && idAvail ? "✓ 사용가능" : "중복확인"}</button>
            </div>
            {idChecked && idAvail && <p style={{ color: T.success, fontSize: 11, marginBottom: 8, marginTop: -6 }}>✅ 사용 가능한 아이디입니다.</p>}
            <Label>이름 (표시 이름)</Label>
            <input value={signupName} onChange={e => { setSignupName(e.target.value); setErr(""); }} onFocus={onFocus} onBlur={onBlur} placeholder="홍길동" style={inputStyle} />
            {accountType === "student" && <>
              <Label>학번</Label>
              <input value={signupStudentId} onChange={e => setSignupStudentId(e.target.value)} onFocus={onFocus} onBlur={onBlur}
                placeholder="예: 20211234 (선택)"
                style={{ ...inputStyle, marginBottom: 10 }} />
              <Label>학교</Label>
              <input value={signupSchool} onChange={e => setSignupSchool(e.target.value)} onFocus={onFocus} onBlur={onBlur}
                placeholder="예: 아주대학교 (선택)"
                style={{ ...inputStyle, marginBottom: 10 }} />
              <Label>학과</Label>
              <input value={signupDept} onChange={e => setSignupDept(e.target.value)} onFocus={onFocus} onBlur={onBlur}
                placeholder="예: 컴퓨터공학과 (선택)"
                style={{ ...inputStyle, marginBottom: 10 }} />
            </>}
            <Label>비밀번호</Label>
            <div style={{ position: "relative", marginBottom: 10 }}>
              <input type={showPw ? "text" : "password"} value={signupPw} onChange={e => { setSignupPw(e.target.value); setErr(""); }} onFocus={onFocus} onBlur={onBlur} placeholder="4자 이상 입력" style={{ ...inputStyle, marginBottom: 0, paddingRight: 42 }} />
              <button onClick={() => setShowPw(v => !v)} style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: T.textMuted, cursor: "pointer", padding: 2 }}><SVG d={showPw ? EYE_ON : EYE_OFF} size={15} /></button>
            </div>
            <Label>비밀번호 확인</Label>
            <div style={{ position: "relative", marginBottom: 10 }}>
              <input type={showPw ? "text" : "password"} value={signupPwC} onChange={e => { setSignupPwC(e.target.value); setErr(""); }} onFocus={onFocus} onBlur={onBlur} placeholder="비밀번호 재입력" style={{ ...inputStyle, marginBottom: 0, paddingRight: 42, borderColor: signupPwC && signupPw !== signupPwC ? T.danger : T.border2 }} />
              {signupPwC && <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", fontSize: 14, color: signupPw === signupPwC ? T.success : T.danger }}>{signupPw === signupPwC ? "✓" : "✗"}</span>}
            </div>
          </>
        )}
        {err && <div style={{ padding: "10px 14px", background: `${T.danger}12`, border: `1px solid ${T.danger}44`, borderRadius: 9, color: T.danger, fontSize: 12, marginBottom: 12, fontWeight: 600 }}>⚠️ {err}</div>}
        <button aria-label={mode === "login" ? "로그인" : "회원가입"} onClick={mode === "login" ? goLogin : goSignup} disabled={isDisabled} style={{ width: "100%", padding: "12px 0", border: "none", borderRadius: 10, cursor: isDisabled ? "default" : "pointer", marginTop: 4, background: isDisabled ? T.border2 : `linear-gradient(135deg,${T.accent},${T.accentSub})`, color: isDisabled ? T.textMuted : "#fff", fontSize: 14, fontWeight: 700, fontFamily: "inherit", transition: "all .2s" }}>
          {(busy || globalLoading) ? "처리 중..." : mode === "login" ? "로그인" : "회원가입"}
        </button>

        {/* 구분선 */}
        <div style={{ display:"flex", alignItems:"center", gap: 10, margin: "16px 0" }}>
          <div style={{ flex: 1, height: 1, background: T.border2 }} />
          <span style={{ ...SS.t11, color:T.textMuted }}>또는</span>
          <div style={{ flex: 1, height: 1, background: T.border2 }} />
        </div>

        {/* 구글 로그인 */}
        <button onClick={handleGoogleLogin} disabled={googleLoading || globalLoading}
          style={{ width: "100%", padding: "11px 0", border: `1px solid ${T.border2}`, borderRadius: 10, cursor: googleLoading ? "default" : "pointer", background: T.surfaceHover, color: T.text, fontSize: 13, fontWeight: 600, fontFamily: "inherit", display:"flex", alignItems:"center", justifyContent: "center", gap: 10, transition: "all .2s" }}
          onMouseEnter={e => { if (!googleLoading) e.currentTarget.style.borderColor = "#4285f4"; }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = T.border2; }}>
          {/* Google G 로고 SVG */}
          <svg width="18" height="18" viewBox="0 0 48 48">
            <path fill="#EA4335" d="M24 9.5c3.2 0 5.9 1.1 8.1 2.9l6-6C34.4 3.1 29.5 1 24 1 14.8 1 6.9 6.3 3.2 14l7 5.4C12.1 13.3 17.6 9.5 24 9.5z"/>
            <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h12.7c-.6 3-2.3 5.5-4.9 7.2l7.5 5.8c4.4-4 6.9-10 6.9-17z"/>
            <path fill="#FBBC05" d="M10.2 28.6A14.7 14.7 0 019.5 24c0-1.6.3-3.1.7-4.6L3.2 14A23.8 23.8 0 001 24c0 3.8.9 7.4 2.2 10.7l7-5.4-.1-.7z"/>
            <path fill="#34A853" d="M24 47c5.4 0 10-1.8 13.3-4.8l-7.5-5.8c-1.8 1.2-4.1 2-5.8 2-6.4 0-11.9-3.8-14-9.4l-7 5.4C6.9 41.7 14.8 47 24 47z"/>
          </svg>
          {googleLoading ? "연결 중..." : "Google 계정으로 계속하기"}
        </button>

        <p style={{ color: T.textMuted, fontSize: 11, textAlign: "center", marginTop: 18 }}>
          {mode === "login" ? "계정이 없으신가요?" : "이미 계정이 있으신가요?"}{" "}
          <button onClick={() => switchMode(mode === "login" ? "signup" : "login")} style={{ background: "none", border: "none", color: T.accent, fontSize: 11, fontWeight: 700, cursor: "pointer", padding: 0, fontFamily: "inherit" }}>
            {mode === "login" ? "회원가입" : "로그인"}
          </button>
        </p>
      </div>
    </div>
  );
}

// ─── MY PROFILE SCREEN ───────────────────────────────────

// ─── 전역 시간표 등록 화면 (모든 프로젝트 일괄 적용) ────────────────────────
// ─── 시간표 편집 컴포넌트 ──────────────────────────────────────
// AI 인식 결과를 수정: 수업 삭제, 과목명·요일·시간 편집, 수업 직접 추가
// ─── 시간표 편집 컴포넌트 ─────────────────────────────────────────
// 클릭/드래그로 수업 시간 블록을 직접 그리거나 지울 수 있는 시각적 편집기
function TimetableEditor({ T, slots, onUpdate, onSave, onCancel, applying, DAY_LABELS }) {
  const HOURS   = Array.from({length:15}, (_,i)=>i+8); // 8~22
  const MINUTES = [0,30];

  const [subjectModal, setSubjectModal] = useState(null);
  const [subjectInput, setSubjectInput] = useState("");

  // dragRef: mode = "draw" | "erase" | "extend_top" | "extend_bottom"
  const dragRef = useRef({ active:false, mode:"draw", subject:"", di:-1, cells:[], lastDir:1 });

  const existingSubjects = [...new Set(slots.map(s=>s.subject).filter(s=>s!=="__new__"))];

  // ── slots → cellMap
  const buildCellMap = (ss) => {
    const m = {};
    ss.forEach(s => {
      const startMin = s.startHour*60+(s.startMinute||0);
      const endMin   = s.endHour*60+(s.endMinute||0);
      HOURS.forEach(h => MINUTES.forEach(mn => {
        const sm = h*60+mn;
        if (sm>=startMin && sm<endMin) m[`${s.dayIdx}_${h}_${mn}`] = s.subject;
      }));
    });
    return m;
  };
  const cellMap = buildCellMap(slots);

  // ── cellMap → slots
  const cellMapToSlots = (map) => {
    const result = [];
    for (let di=0;di<=6;di++) {
      const entries = Object.entries(map)
        .filter(([k])=>k.startsWith(`${di}_`) && map[k]!=="__new__")
        .map(([k,subj])=>{ const [,h,mn]=k.split("_").map(Number); return {h,mn,subj,min:h*60+mn}; })
        .sort((a,b)=>a.min-b.min);
      if (!entries.length) continue;
      let group=[entries[0]];
      for (let i=1;i<entries.length;i++) {
        const prev=group[group.length-1], cur=entries[i];
        if (cur.min-prev.min===30 && cur.subj===prev.subj) group.push(cur);
        else { result.push(grpToSlot(di,group)); group=[cur]; }
      }
      result.push(grpToSlot(di,group));
    }
    return result.map((s,i)=>({...s,_id:i,_color:CLASS_COLORS[i%CLASS_COLORS.length]}));
  };
  const grpToSlot=(di,g)=>{
    const f=g[0],l=g[g.length-1],em=l.min+30;
    return {dayIdx:di,startHour:f.h,startMinute:f.mn,endHour:Math.floor(em/60),endMinute:em%60,subject:f.subj};
  };

  const getKey=(di,h,m)=>`${di}_${h}_${m}`;
  const prevKey=(di,h,m)=>(m===0?getKey(di,h-1,30):getKey(di,h,0));
  const nextKey=(di,h,m)=>(m===30?getKey(di,h+1,0):getKey(di,h,30));

  const subjColorMap = {};
  slots.forEach(s=>{if(!subjColorMap[s.subject])subjColorMap[s.subject]=s._color||CLASS_COLORS[Object.keys(subjColorMap).length%CLASS_COLORS.length];});

  // ── 셀 본체 mousedown (그리기 or 삭제)
  const handleCellMouseDown = (e, di, h, m) => {
    e.stopPropagation();
    const key=getKey(di,h,m);
    const existing=cellMap[key];
    if (existing && existing!=="__new__") {
      // 삭제 모드
      dragRef.current={active:true,mode:"erase",subject:"",di,cells:[{h,m}]};
      const nm={...cellMap}; delete nm[key];
      onUpdate(cellMapToSlots(nm));
    } else if (!existing) {
      // 그리기 모드
      dragRef.current={active:true,mode:"draw",subject:"__new__",di,cells:[{h,m}]};
      onUpdate(cellMapToSlots({...cellMap,[key]:"__new__"}));
    }
  };

  // ── 상단 핸들 mousedown (위로 연장/축소)
  const handleTopMouseDown = (e, di, h, m) => {
    e.stopPropagation();
    const key=getKey(di,h,m);
    const subj=cellMap[key];
    if (!subj||subj==="__new__") return;
    dragRef.current={active:true,mode:"extend_top",subject:subj,di,startCell:{h,m},cells:[{h,m}]};
  };

  // ── 하단 핸들 mousedown (아래로 연장/축소)
  const handleBottomMouseDown = (e, di, h, m) => {
    e.stopPropagation();
    const key=getKey(di,h,m);
    const subj=cellMap[key];
    if (!subj||subj==="__new__") return;
    dragRef.current={active:true,mode:"extend_bottom",subject:subj,di,startCell:{h,m},cells:[{h,m}]};
  };

  const handleCellMouseEnter = (di, h, m) => {
    if (!dragRef.current.active || dragRef.current.di!==di) return;
    const key=getKey(di,h,m);
    const mode=dragRef.current.mode;

    if (mode==="erase") {
      if (dragRef.current.cells.some(c=>c.h===h&&c.m===m)) return;
      dragRef.current.cells.push({h,m});
      const nm={...cellMap}; delete nm[key];
      onUpdate(cellMapToSlots(nm));

    } else if (mode==="draw") {
      if (dragRef.current.cells.some(c=>c.h===h&&c.m===m)) return;
      dragRef.current.cells.push({h,m});
      const nm={...cellMap,[key]:"__new__"};
      onUpdate(cellMapToSlots(nm));

    } else if (mode==="extend_top") {
      // 위 방향: 블록 앞쪽을 확장하거나 축소
      // 현재 같은 subject인 블록의 첫 셀 찾기
      const curMin=h*60+m;
      const subj=dragRef.current.subject;
      const nm={...cellMap};
      // 드래그한 위치까지 블록 범위를 재조정
      // 블록의 원래 끝(마지막 셀) 유지, 시작을 드래그 위치로
      const origStart=dragRef.current.startCell;
      const origStartMin=origStart.h*60+origStart.m;
      // 블록 전체 끝 찾기
      let endMin=origStartMin;
      HOURS.forEach(hh=>MINUTES.forEach(mm=>{
        if(nm[getKey(di,hh,mm)]===subj){const sm=hh*60+mm;if(sm>endMin)endMin=sm;}
      }));
      // 기존 subj 셀 모두 지우기
      Object.keys(nm).forEach(k=>{if(nm[k]===subj&&k.startsWith(`${di}_`))delete nm[k];});
      // curMin ~ endMin 다시 채우기
      const newStartMin=Math.min(curMin,endMin);
      HOURS.forEach(hh=>MINUTES.forEach(mm=>{
        const sm=hh*60+mm;
        if(sm>=newStartMin&&sm<=endMin) nm[getKey(di,hh,mm)]=subj;
      }));
      onUpdate(cellMapToSlots(nm));

    } else if (mode==="extend_bottom") {
      const curMin=h*60+m;
      const subj=dragRef.current.subject;
      const nm={...cellMap};
      // 블록의 원래 시작 유지, 끝을 드래그 위치로
      let startMin=Infinity;
      HOURS.forEach(hh=>MINUTES.forEach(mm=>{
        if(nm[getKey(di,hh,mm)]===subj){const sm=hh*60+mm;if(sm<startMin)startMin=sm;}
      }));
      // 기존 subj 셀 모두 지우기
      Object.keys(nm).forEach(k=>{if(nm[k]===subj&&k.startsWith(`${di}_`))delete nm[k];});
      // startMin ~ curMin 다시 채우기
      const newEndMin=Math.max(curMin,startMin);
      HOURS.forEach(hh=>MINUTES.forEach(mm=>{
        const sm=hh*60+mm;
        if(sm>=startMin&&sm<=newEndMin) nm[getKey(di,hh,mm)]=subj;
      }));
      onUpdate(cellMapToSlots(nm));
    }
  };

  const handleMouseUp = () => {
    if (!dragRef.current.active) return;
    const { mode, cells } = dragRef.current;
    dragRef.current.active=false;
    if (mode==="draw" && cells.length>0) {
      setSubjectInput(""); setSubjectModal({di:dragRef.current.di, cells});
    }
  };

  const confirmSubject = () => {
    if (!subjectModal) return;
    const name=subjectInput.trim()||"새 수업";
    const nm={...cellMap};
    Object.keys(nm).forEach(k=>{if(nm[k]==="__new__")delete nm[k];});
    subjectModal.cells.forEach(({h,m})=>{ nm[getKey(subjectModal.di,h,m)]=name; });
    onUpdate(cellMapToSlots(nm));
    setSubjectModal(null);
  };

  const cancelSubject = () => {
    if (!subjectModal) return;
    const nm={...cellMap};
    Object.keys(nm).forEach(k=>{if(nm[k]==="__new__")delete nm[k];});
    subjectModal.cells.forEach(({h,m})=>{delete nm[getKey(subjectModal.di,h,m)];});
    onUpdate(cellMapToSlots(nm));
    setSubjectModal(null);
  };

  return (
    <div style={{background:T.surface,border:`2px solid ${T.success}44`,borderRadius:14,padding:"20px 24px",marginBottom:16}}
      onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp}>
      {/* 헤더 */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
        <div>
          <h3 style={{color:T.text,fontSize:15,fontWeight:700,marginBottom:3}}>✅ 시간표 수정 — {slots.filter(s=>s.subject!=="__new__").length}개 수업</h3>
          <p style={{color:T.textMuted,fontSize:11}}>
            <span style={{fontWeight:700,color:T.text}}>빈 셀 드래그</span> → 수업 추가 &nbsp;·&nbsp;
            <span style={{fontWeight:700,color:T.text}}>수업 블록 클릭</span> → 삭제 &nbsp;·&nbsp;
            <span style={{fontWeight:700,color:T.accent}}>▲▼ 핸들 드래그</span> → 시간 연장/축소
          </p>
        </div>
        <button onClick={()=>onUpdate([])} style={{padding:"5px 12px",background:"transparent",border:`1px solid ${T.border2}`,borderRadius:7,color:T.textSub,fontSize:11,cursor:"pointer",fontFamily:"inherit"}}>전체 초기화</button>
      </div>

      {/* 그리드 */}
      <div style={{overflowX:"auto",userSelect:"none",marginBottom:14}}>
        <table style={{borderCollapse:"collapse",width:"100%",tableLayout:"fixed"}}>
          <thead>
            <tr>
              <th style={{width:48,borderBottom:`2px solid ${T.border}`}}></th>
              {DAY_LABELS.slice(0,5).map(d=>(
                <th key={d} style={{padding:"5px 0",color:T.textSub,fontWeight:700,borderBottom:`2px solid ${T.border}`,textAlign:"center",fontSize:13}}>{d}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {HOURS.flatMap(h=>MINUTES.map(m=>{
              const isHour=m===0;
              return (
                <tr key={`${h}_${m}`}>
                  {isHour&&<td rowSpan={2} style={{textAlign:"right",paddingRight:8,fontSize:10,color:T.textMuted,borderRight:`2px solid ${T.border}`,verticalAlign:"top",paddingTop:3,background:T.surfaceHover,width:48}}>{h}시</td>}
                  {[0,1,2,3,4].map(di=>{
                    const key=getKey(di,h,m);
                    const subj=cellMap[key];
                    const isNew=subj==="__new__";
                    const color=isNew?T.accent:(subj?subjColorMap[subj]||T.accent:null);
                    const pk=prevKey(di,h,m), nk=nextKey(di,h,m);
                    const isFirst=subj&&!isNew&&(cellMap[pk]!==subj);
                    const isLast =subj&&!isNew&&(!cellMap[nk]||cellMap[nk]!==subj);

                    return (
                      <td key={di}
                        onMouseEnter={()=>handleCellMouseEnter(di,h,m)}
                        style={{
                          height:22,
                          border:`1px solid ${T.border}`,
                          borderTop:isHour?`1px solid ${T.border2}`:`1px dotted ${T.border}`,
                          background:color?`${color}40`:"transparent",
                          position:"relative",
                          cursor:subj&&!isNew?"pointer":"crosshair",
                        }}>

                        {/* 셀 클릭/드래그 영역 (핸들 제외 가운데 영역) */}
                        <div
                          onMouseDown={e=>handleCellMouseDown(e,di,h,m)}
                          style={{
                            position:"absolute",
                            top:isFirst?8:0,
                            bottom:isLast?8:0,
                            left:0, right:0,
                            zIndex:1,
                          }}
                        />

                        {/* 수업명 텍스트 */}
                        {isFirst&&subj&&!isNew&&(
                          <div style={{position:"absolute",top:2,left:5,right:5,fontSize:9,fontWeight:700,color:color,overflow:"hidden",whiteSpace:"nowrap",textOverflow:"ellipsis",pointerEvents:"none",zIndex:3,textShadow:"0 0 3px rgba(255,255,255,.9)"}}>
                            {subj}
                          </div>
                        )}

                        {/* 왼쪽 컬러 바 */}
                        {color&&<div style={{position:"absolute",left:0,top:0,bottom:0,width:3,background:color,opacity:0.9,pointerEvents:"none",zIndex:2}}/>}

                        {/* ▲ 상단 핸들 (블록 첫 셀) */}
                        {isFirst&&(
                          <div
                            onMouseDown={e=>handleTopMouseDown(e,di,h,m)}
                            title="▲ 드래그: 시작 시간 변경"
                            style={{
                              position:"absolute", top:0, left:0, right:0, height:8,
                              cursor:"n-resize", zIndex:4,
                              background:`${color}99`,
                              display:"flex", alignItems:"center", justifyContent:"center",
                            }}>
                            <div style={{width:16,height:2,background:color,borderRadius:1,opacity:0.9}}/>
                          </div>
                        )}

                        {/* ▼ 하단 핸들 (블록 마지막 셀) */}
                        {isLast&&(
                          <div
                            onMouseDown={e=>handleBottomMouseDown(e,di,h,m)}
                            title="▼ 드래그: 종료 시간 변경"
                            style={{
                              position:"absolute", bottom:0, left:0, right:0, height:8,
                              cursor:"s-resize", zIndex:4,
                              background:`${color}99`,
                              display:"flex", alignItems:"center", justifyContent:"center",
                            }}>
                            <div style={{width:16,height:2,background:color,borderRadius:1,opacity:0.9}}/>
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            }))}
          </tbody>
        </table>
      </div>

      {/* 과목 태그 */}
      {existingSubjects.length>0&&(
        <div style={{display:"flex",flexWrap:"wrap",gap:6,marginBottom:16}}>
          {existingSubjects.map(subj=>(
            <div key={subj} style={{display:"flex",alignItems:"center",gap:5,padding:"4px 10px",background:(subjColorMap[subj]||T.accent)+"25",border:`1px solid ${(subjColorMap[subj]||T.accent)}55`,borderRadius:7,fontSize:11,color:T.text}}>
              <span style={{width:9,height:9,borderRadius:"50%",background:subjColorMap[subj]||T.accent,flexShrink:0}}/>
              {subj}
              <button onClick={()=>{
                const nm={...cellMap};
                Object.keys(nm).forEach(k=>{if(nm[k]===subj)delete nm[k];});
                onUpdate(cellMapToSlots(nm));
              }} style={{background:"none",border:"none",color:T.danger,cursor:"pointer",fontSize:11,padding:0,marginLeft:2}}>🗑</button>
            </div>
          ))}
        </div>
      )}

      {/* 저장/취소 */}
      <div style={{display:"flex",gap:10}}>
        <button onClick={onCancel} style={{padding:"9px 18px",background:T.surfaceHover,border:`1px solid ${T.border2}`,borderRadius:9,color:T.textSub,fontSize:13,cursor:"pointer",fontFamily:"inherit"}}>취소</button>
        <button onClick={onSave} disabled={applying}
          style={{padding:"9px 24px",background:`linear-gradient(135deg,${T.accent},${T.accentSub})`,border:"none",borderRadius:9,color:"#fff",fontSize:13,fontWeight:700,cursor:applying?"default":"pointer",fontFamily:"inherit"}}>
          {applying?"저장 중...":"✅ 시간표 저장하기"}
        </button>
      </div>

      {/* 과목명 입력 모달 */}
      {subjectModal&&(
        <div style={{position:"fixed",inset:0,zIndex:600,background:"rgba(0,0,0,.45)",display:"flex",alignItems:"center",justifyContent:"center"}}>
          <div onClick={e=>e.stopPropagation()} style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:14,padding:26,width:340,boxShadow:"0 16px 50px rgba(0,0,0,.3)"}}>
            <h3 style={{color:T.text,fontSize:15,fontWeight:800,marginBottom:6}}>📚 수업명 입력</h3>
            <p style={{color:T.textMuted,fontSize:11,marginBottom:12}}>
              {DAY_LABELS[subjectModal.di]}요일 {subjectModal.cells[0].h}:{String(subjectModal.cells[0].m).padStart(2,"0")} ~
            </p>
            {existingSubjects.length>0&&(
              <div style={{marginBottom:12}}>
                <p style={{color:T.textSub,fontSize:11,fontWeight:700,marginBottom:6}}>기존 수업 선택</p>
                <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
                  {existingSubjects.map(s=>(
                    <button key={s} onClick={()=>setSubjectInput(s)}
                      style={{padding:"4px 10px",background:subjectInput===s?`${subjColorMap[s]||T.accent}25`:`${subjColorMap[s]||T.accent}12`,border:`1.5px solid ${subjColorMap[s]||T.accent}${subjectInput===s?"":"44"}`,borderRadius:7,color:subjectInput===s?(subjColorMap[s]||T.accent):T.text,fontSize:11,fontWeight:subjectInput===s?700:400,cursor:"pointer",fontFamily:"inherit"}}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <input autoFocus value={subjectInput} onChange={e=>setSubjectInput(e.target.value)}
              onKeyDown={e=>{if(e.key==="Enter")confirmSubject();if(e.key==="Escape")cancelSubject();}}
              placeholder="새 수업명 직접 입력"
              style={{width:"100%",padding:"10px 13px",background:T.surfaceHover,border:`1px solid ${T.border2}`,borderRadius:8,color:T.text,fontSize:13,outline:"none",fontFamily:"inherit",boxSizing:"border-box",marginBottom:16}}/>
            <div style={{display:"flex",gap:8}}>
              <button onClick={cancelSubject} style={{flex:1,padding:"9px 0",background:"transparent",border:`1px solid ${T.border2}`,borderRadius:8,color:T.textSub,fontSize:12,cursor:"pointer",fontFamily:"inherit"}}>취소</button>
              <button onClick={confirmSubject} style={{flex:2,padding:"9px 0",background:`linear-gradient(135deg,${T.accent},${T.accentSub})`,border:"none",borderRadius:8,color:"#fff",fontSize:12,fontWeight:700,cursor:"pointer",fontFamily:"inherit"}}>추가</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function GlobalTimetableScreen({ T, currentAccount, notify, onBack, lang }) {
  const [loading, setLoading]       = useState(false);
  const [pending, setPending]       = useState(null);   // 편집 중인 슬롯 (null = 편집 안함)
  const [applying, setApplying]     = useState(false);
  const [savedSlots, setSavedSlots] = useState([]);
  const fileRef = useRef(null);
  const DAY_LABELS = ["월","화","수","목","금","토","일"];

  // 저장된 시간표 불러오기
  useEffect(() => {
    if (!currentAccount?.id) return;
    supabase.from("accounts").select("timetable_slots").eq("id", currentAccount.id).maybeSingle()
      .then(({ data }) => {
        if (data?.timetable_slots) try { setSavedSlots(JSON.parse(data.timetable_slots)); } catch {}
      });
  }, [currentAccount?.id]);

  // 에브리타임 업로드
  const handleFile = async (f) => {
    if (!f) return;
    setLoading(true);
    try {
      const { base64, imageType, w, h } = await preprocessTimetableImage(f);
      let hourMap = [];
      try {
        const p1 = await callClaude({ maxTokens:500, image:base64, imageType,
          prompt:`이 이미지는 에브리타임 시간표입니다. (${w}×${h}px)\n왼쪽 첫 번째 열에 있는 시간 레이블(예: 9시, 10시...)을 모두 찾아주세요.\nJSON만 출력: {"hours":[{"hour":9,"y":120}]}` });
        hourMap = (JSON.parse(p1.text.replace(/```json|```/g,"").trim()).hours||[]).sort((a,b)=>a.y-b.y);
      } catch {}
      const coordHint = hourMap.length>=2
        ? "[좌표 참고]\n"+hourMap.map(hm=>`  ${hm.hour}시 → y≈${hm.y}px`).join("\n")+"\n" : "";
      const p2 = await callClaude({ maxTokens:3000, image:base64, imageType,
        prompt:`이미지는 에브리타임 시간표입니다. (${w}×${h}px)\n${coordHint}[규칙] 블록 텍스트 사용, 모든 블록 추출, 같은 수업 요일별 별도, dayIdx:0=월~6=일, 분은 0 또는 30\n[출력] JSON만: {"slots":[{"dayIdx":0,"startHour":10,"startMinute":0,"endHour":12,"endMinute":0,"subject":"수업명"}]}` });
      if (!p2.text) throw new Error("AI 응답이 비어 있습니다.");
      let jsonStr = p2.text;
      const fM=jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/); if(fM) jsonStr=fM[1];
      const bM=jsonStr.match(/\{[\s\S]*\}/); if(bM) jsonStr=bM[0];
      const slots = (JSON.parse(jsonStr.trim()).slots||[]).map((s,i)=>({...s,_id:i,_color:CLASS_COLORS[i%CLASS_COLORS.length]}));
      if (!slots.length) { notify("수업을 인식하지 못했습니다. 아래 편집창에서 직접 추가하세요.", "err"); setPending([]); return; }
      setPending(slots); // 인식 완료 → 즉시 편집 모드
    } catch(e) {
      console.error("[시간표]", e);
      notify("인식 오류: "+e.message, "err");
      setPending([]); // 실패해도 빈 편집창 열기
    }
    finally { setLoading(false); }
  };

  const applyGlobal = async () => {
    if (!pending) return;
    setApplying(true);
    try {
      await supabase.from("accounts").update({ timetable_slots: JSON.stringify(pending) }).eq("id", currentAccount.id);
      setSavedSlots(pending); setPending(null);
      notify("✅ 시간표 저장 완료! 모든 프로젝트 회의 조율에 자동 적용됩니다.");
    } catch(e) { notify("저장 실패: "+e.message, "err"); }
    finally { setApplying(false); }
  };

  return (
    <div style={{minHeight:"100vh",background:T.bg,fontFamily:"'Pretendard','Apple SD Gothic Neo',sans-serif",padding:"40px 24px"}}>
      <div style={{maxWidth:900,margin:"0 auto"}}>
        <button onClick={onBack} style={{marginBottom:20,padding:"6px 14px",background:T.surfaceHover,border:`1px solid ${T.border2}`,borderRadius:8,color:T.textSub,fontSize:12,cursor:"pointer",fontFamily:"inherit"}}>← 뒤로</button>
        <h1 style={{color:T.text,fontSize:22,fontWeight:800,marginBottom:4}}>📅 내 시간표 등록</h1>
        <p style={{color:T.textSub,fontSize:13,marginBottom:24}}>에브리타임 시간표를 업로드하거나 직접 편집해서 등록하세요. 모든 프로젝트 회의 조율에 자동 적용됩니다.</p>

        {/* 업로드 버튼 */}
        {!pending && (
          <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:14,padding:24,marginBottom:20}}>
            <input type="file" accept="image/*" ref={fileRef} style={{display:"none"}} onChange={e=>handleFile(e.target.files?.[0])}/>
            <div style={{display:"flex",alignItems:"center",gap:12,flexWrap:"wrap"}}>
              <button onClick={()=>fileRef.current?.click()} disabled={loading}
                style={{display:"flex",alignItems:"center",gap:10,padding:"12px 22px",background:loading?T.border2:`linear-gradient(135deg,${T.accent},${T.accentSub})`,border:"none",borderRadius:10,color:loading?T.textMuted:"#fff",fontSize:14,fontWeight:700,cursor:loading?"default":"pointer",fontFamily:"inherit"}}>
                {loading?"🔍 AI 인식 중... (10~20초 소요)":"📷 에브리타임 시간표 업로드"}
              </button>
              <button onClick={()=>setPending(savedSlots.length>0?[...savedSlots]:[])
                } style={{padding:"12px 20px",background:T.surfaceHover,border:`1px solid ${T.border2}`,borderRadius:10,color:T.textSub,fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}>
                ✏️ 직접 편집
              </button>
            </div>
            <p style={{color:T.textMuted,fontSize:11,marginTop:10}}>에브리타임 앱 → 시간표 탭 → 스크린샷 후 업로드. 업로드 후 편집창에서 수정할 수 있습니다.</p>
          </div>
        )}

        {/* 편집 중 */}
        {pending && (
          <TimetableEditor
            T={T} slots={pending} onUpdate={setPending}
            onSave={applyGlobal} onCancel={()=>setPending(null)}
            applying={applying} DAY_LABELS={DAY_LABELS}
          />
        )}

        {/* 현재 저장된 시간표 */}
        {savedSlots.length>0 && !pending && (
          <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:14,padding:"18px 24px"}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
              <h3 style={{color:T.text,fontSize:14,fontWeight:700}}>📋 현재 저장된 시간표 ({savedSlots.length}개 수업)</h3>
              <div style={{display:"flex",gap:8,alignItems:"center"}}>
                <span style={{color:T.success,fontSize:12,fontWeight:600}}>✅ 적용 중</span>
                <button onClick={()=>setPending([...savedSlots])}
                  style={{padding:"5px 14px",background:`${T.accent}15`,border:`1px solid ${T.accent}44`,borderRadius:8,color:T.accent,fontSize:12,fontWeight:700,cursor:"pointer",fontFamily:"inherit"}}>
                  ✏️ 시간표 수정
                </button>
              </div>
            </div>
            <div style={{display:"flex",flexWrap:"wrap",gap:7}}>
              {savedSlots.map((s,i)=>(
                <div key={i} style={{padding:"5px 11px",background:(s._color||T.accent)+"25",border:`1px solid ${(s._color||T.accent)}55`,borderRadius:7,fontSize:11,color:T.text}}>
                  <span style={{color:T.textMuted}}>{DAY_LABELS[s.dayIdx]} </span>
                  {s.startHour}:{String(s.startMinute||0).padStart(2,"0")}~{s.endHour}:{String(s.endMinute||0).padStart(2,"0")}
                  <strong style={{marginLeft:5}}>{s.subject}</strong>
                </div>
              ))}
            </div>
          </div>
        )}
        {savedSlots.length===0&&!pending&&!loading&&(
          <div style={{padding:28,background:`${T.accent}06`,border:`1px dashed ${T.accent}44`,borderRadius:12,textAlign:"center"}}>
            <p style={{color:T.textMuted,fontSize:13}}>아직 저장된 시간표가 없습니다.<br/>위 버튼으로 업로드하거나 직접 편집하세요.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function ProfessorScreen({ T, dark, setDark, projects, loginName, currentAccount, notify, notifications, onClearNotif, onAddNotif, sideCollapsed, onSideCollapse, onLogout, onRefresh, onRealtimeSubscribe }) {
  const [selectedProject, setSelectedProject] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const sideW = sideCollapsed ? 60 : 240;
  const today = new Date().toISOString().slice(0,10);

  // 교수 계정에서 "삭제" = 지도교수 연동 해제 (프로젝트 자체는 유지)
  const handleUnlinkProject = async (id) => {
    setDeleting(true);
    try {
      await supabase.from("projects").update({ advisor_account_id: null }).eq("id", id);
      if (onRefresh) await onRefresh();
      notify("✅ 프로젝트 연동이 해제되었습니다. 학생 팀의 프로젝트는 그대로 유지됩니다.");
      if (selectedProject?.id === id) setSelectedProject(null);
    } catch(e) { notify("연동 해제 실패: "+e.message, "err"); }
    finally { setDeleting(false); setConfirmDeleteId(null); }
  };

  // ── 교수 폴더 (Supabase DB 기반 — 학생과 공유 가능)
  const [profFolders, setProfFolders] = useState([]);
  const [folderAssignments, setFolderAssignments] = useState([]); // [{project_id, folder_id}]
  const [openProfFolderId, setOpenProfFolderId] = useState(null);
  const [showNewProfFolder, setShowNewProfFolder] = useState(false);
  const [newProfFolderName, setNewProfFolderName] = useState("");
  const [editingProfFolder, setEditingProfFolder] = useState(null);
  const [dragOverProfFolder, setDragOverProfFolder] = useState(null);

  const profAssignKey = `prof_folder_assigns_${currentAccount?.id}`;
  const saveAssignsLocal = (assigns) => {
    try { localStorage.setItem(profAssignKey, JSON.stringify(assigns)); } catch {}
  };
  const loadAssignsLocal = () => {
    try { return JSON.parse(localStorage.getItem(profAssignKey) || "[]"); } catch { return []; }
  };

  // 폴더 + assignments 로드
  const loadProfFolders = async () => {
    if (!currentAccount?.id) return;
    const [folders, dbAssigns] = await Promise.all([
      sbGetProfFolders(currentAccount.id),
      sbGetFolderAssignments(currentAccount.id),
    ]);
    setProfFolders(folders);
    // DB에 데이터가 있으면 DB 우선, 없으면(테이블 미존재 등) localStorage 사용
    const localAssigns = loadAssignsLocal();
    let finalAssigns = dbAssigns.length > 0 ? dbAssigns : localAssigns;
    if (dbAssigns.length > 0) saveAssignsLocal(dbAssigns); // DB와 로컬 동기화

    // projects.meeting_slots 기반 자동 배정 (폴더 ID 또는 과목명으로 매칭)
    const folderIds = new Set(folders.map(f => f.id));
    const folderByName = Object.fromEntries(folders.map(f => [f.name, f.id]));
    projects.forEach(proj => {
      const alreadyAssigned = finalAssigns.find(a => a.project_id === proj.id);
      if (alreadyAssigned) return;

      // 방법 1: profFolderId로 폴더 ID 매칭
      if (proj.profFolderId && folderIds.has(proj.profFolderId)) {
        finalAssigns = [...finalAssigns, { project_id: proj.id, folder_id: proj.profFolderId }];
        return;
      }
      // 방법 2: 과목명으로 폴더명 매칭
      const cName = proj.meetingSlots?._courseName;
      if (cName && folderByName[cName]) {
        finalAssigns = [...finalAssigns, { project_id: proj.id, folder_id: folderByName[cName] }];
      }
    });

    setFolderAssignments(finalAssigns);
    saveAssignsLocal(finalAssigns);
  };

  useEffect(() => { loadProfFolders(); }, [currentAccount?.id]);

  // projects 또는 profFolders 변경 시 자동 배정 재실행
  // ① profFolderId로 정확히 매칭 ② 폴더 ID 없으면 과목명(_courseName)으로 폴더명 매칭
  useEffect(() => {
    if (!profFolders.length || !projects.length) return;
    const folderIds = new Set(profFolders.map(f => f.id));
    const folderByName = Object.fromEntries(profFolders.map(f => [f.name, f.id]));

    setFolderAssignments(prev => {
      const existingPids = new Set(prev.map(a => a.project_id));
      const toAdd = [];

      projects.forEach(proj => {
        if (existingPids.has(proj.id)) return; // 이미 배정됨

        // 방법 1: profFolderId로 폴더 ID 매칭
        if (proj.profFolderId && folderIds.has(proj.profFolderId)) {
          toAdd.push({ project_id: proj.id, folder_id: proj.profFolderId });
          return;
        }

        // 방법 2: 과목명으로 폴더명 매칭 (profFolderId 저장 실패해도 동작)
        const courseName = proj.meetingSlots?._courseName;
        if (courseName && folderByName[courseName]) {
          toAdd.push({ project_id: proj.id, folder_id: folderByName[courseName] });
        }
      });

      if (!toAdd.length) return prev;
      const updated = [...prev, ...toAdd];
      saveAssignsLocal(updated);
      return updated;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, profFolders]);

  const createProfFolder = async () => {
    if (!newProfFolderName.trim()) return;
    try {
      const f = await sbCreateProfFolder(currentAccount.id, newProfFolderName.trim());
      setProfFolders(prev => [...prev, f]);
      setNewProfFolderName(""); setShowNewProfFolder(false);
    } catch(e) { notify("폴더 생성 실패: " + e.message, "err"); }
  };

  const renameProfFolder = async (fId, name) => {
    if (!name.trim()) return;
    try {
      await sbRenameProfFolder(fId, name.trim());
      setProfFolders(prev => prev.map(f => f.id === fId ? {...f, name: name.trim()} : f));
    } catch(e) { notify("이름 변경 실패: " + e.message, "err"); }
  };

  const deleteProfFolder = async (fId) => {
    try {
      await sbDeleteProfFolder(fId);
      setProfFolders(prev => prev.filter(f => f.id !== fId));
      const newAssigns = folderAssignments.filter(a => a.folder_id !== fId);
      setFolderAssignments(newAssigns);
      saveAssignsLocal(newAssigns);
      if (openProfFolderId === fId) setOpenProfFolderId(null);
    } catch(e) { notify("폴더 삭제 실패: " + e.message, "err"); }
  };

  const dropToProfFolder = async (fId, projectId) => {
    // localStorage + state를 즉시 업데이트 (절대 되돌리지 않음)
    const newAssigns = [...folderAssignments.filter(a => a.project_id !== projectId), { project_id: projectId, folder_id: fId }];
    setFolderAssignments(newAssigns);
    saveAssignsLocal(newAssigns);
    // DB는 선택적 동기화 — 실패해도 되돌리지 않음
    sbAssignProjectToFolder(projectId, fId).catch(() => {});
  };

  const removeFromProfFolder = async (fId, projectId) => {
    const newAssigns = folderAssignments.filter(a => !(a.project_id === projectId && a.folder_id === fId));
    setFolderAssignments(newAssigns);
    saveAssignsLocal(newAssigns);
    sbAssignProjectToFolder(projectId, null).catch(() => {});
  };

  // assignments 기반으로 폴더 내 프로젝트 계산
  const getProjectsInFolder = (fId) => {
    const pIds = new Set(folderAssignments.filter(a => a.folder_id === fId).map(a => a.project_id));
    return projects.filter(p => pIds.has(p.id));
  };
  const allProfFolderPIds = new Set(folderAssignments.map(a => a.project_id));
  const openProfFolder = profFolders.find(f => f.id === openProfFolderId);
  const openProfFolderProjects = openProfFolder ? getProjectsInFolder(openProfFolderId) : [];
  const visibleProfProjects = projects.filter(p => !allProfFolderPIds.has(p.id));

  // 실시간 구독 — 프로젝트 변경 시 자동 갱신
  useEffect(() => {
    // 마운트 시 즉시 한 번 새로고침 후 폴더 재로드
    if (onRefresh) onRefresh().then(() => loadProfFolders()).catch(() => {});
    if (onRealtimeSubscribe) {
      const unsub = onRealtimeSubscribe();
      return unsub;
    }
  }, []);

  // projects가 바뀔 때(Realtime) 폴더도 함께 재조회 — 학생이 새 과목폴더 만들었을 때 반영
  useEffect(() => {
    if (!currentAccount?.id || !projects.length) return;
    loadProfFolders();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects]);

  const handleRefresh = async () => {
    setRefreshing(true);
    if (onRefresh) await onRefresh().catch(()=>{});
    setRefreshing(false);
  };

  const SIDEBAR_ITEMS = [{ id:"home", icon:"🏠", label:"담당 프로젝트 목록" }];

  return (
    <div style={{ minHeight:"100vh", background:T.bg, display:"flex", fontFamily:"'Pretendard','Apple SD Gothic Neo',sans-serif" }}>
      <Sidebar T={T} dark={dark} setDark={setDark} loginName={loginName} currentAccount={currentAccount}
        activeItem="home" items={SIDEBAR_ITEMS} onItemClick={()=>setSelectedProject(null)}
        notifications={notifications} onClearNotif={onClearNotif} onAddNotif={onAddNotif}
        collapsed={sideCollapsed} onCollapse={onSideCollapse}
        onGoHome={()=>setSelectedProject(null)}
        onLogout={onLogout} />

      <main aria-label="메인 콘텐츠" style={{ marginLeft:sideW, flex:1, padding:"32px 36px", minWidth:0, transition:"margin-left .2s cubic-bezier(.4,0,.2,1)" }}>
        {selectedProject ? (
          <ProfessorProjectView T={T} project={selectedProject} onBack={()=>setSelectedProject(null)} />
        ) : (
          <div>
            {/* 헤더 */}
            <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:28, flexWrap:"wrap", gap:12 }}>
              <div>
                <h1 style={{ color:T.text, fontSize:24, fontWeight:800, marginBottom:4 }}>👨‍🏫 지도 프로젝트 현황</h1>
                <p style={{ color:T.textSub, fontSize:13 }}>학생들이 지도교수로 지정한 프로젝트 목록입니다. 각 팀의 진행상황과 기여도를 한눈에 확인하세요.</p>
              </div>
              <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                <button onClick={()=>setShowNewProfFolder(true)} style={{ padding:"8px 14px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8, color:T.textSub, fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>📁 새 폴더</button>
                <button aria-label="담당 프로젝트 목록 새로고침" onClick={handleRefresh} disabled={refreshing}
                  style={{ padding:"8px 14px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8, color:T.textSub, fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>
                  {refreshing ? "새로고침 중..." : "🔄 새로고침"}
                </button>
              </div>
            </div>

            {/* 새 폴더 모달 */}
            {showNewProfFolder && (
              <div onClick={()=>setShowNewProfFolder(false)} style={{ position:"fixed", inset:0, zIndex:2000, background:"rgba(0,0,0,.5)", display:"flex", alignItems:"center", justifyContent:"center" }}>
                <div onClick={e=>e.stopPropagation()} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:14, padding:28, width:340 }}>
                  <h3 style={{ color:T.text, fontSize:15, fontWeight:700, marginBottom:14 }}>📁 새 폴더 만들기 (과목별)</h3>
                  <input value={newProfFolderName} autoFocus onChange={e=>setNewProfFolderName(e.target.value)}
                    onKeyDown={e=>e.key==="Enter"&&createProfFolder()}
                    placeholder="예: 2025-1학기 캡스톤디자인"
                    style={{ width:"100%", padding:"10px 14px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8, color:T.text, fontSize:13, outline:"none", fontFamily:"inherit", marginBottom:14, boxSizing:"border-box" }} />
                  <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
                    <button onClick={()=>setShowNewProfFolder(false)} style={{ padding:"8px 16px", background:"none", border:`1px solid ${T.border2}`, borderRadius:8, color:T.textSub, cursor:"pointer", fontFamily:"inherit" }}>취소</button>
                    <button onClick={createProfFolder} style={{ padding:"8px 18px", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:8, color:"#fff", fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>만들기</button>
                  </div>
                </div>
              </div>
            )}

            {/* 폴더 이름 편집 모달 */}
            {editingProfFolder && !openProfFolderId && (
              <div onClick={()=>setEditingProfFolder(null)} style={{ position:"fixed", inset:0, zIndex:2000, background:"rgba(0,0,0,.5)", display:"flex", alignItems:"center", justifyContent:"center" }}>
                <div onClick={e=>e.stopPropagation()} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:14, padding:28, width:340 }}>
                  <h3 style={{ color:T.text, fontSize:15, fontWeight:700, marginBottom:14 }}>📁 폴더 이름 수정</h3>
                  <input value={editingProfFolder.name} autoFocus onChange={e=>setEditingProfFolder({...editingProfFolder,name:e.target.value})}
                    onKeyDown={e=>{if(e.key==="Enter"){renameProfFolder(editingProfFolder.id,editingProfFolder.name);setEditingProfFolder(null);}}}
                    style={{ width:"100%", padding:"10px 14px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8, color:T.text, fontSize:13, outline:"none", fontFamily:"inherit", marginBottom:14, boxSizing:"border-box" }} />
                  <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
                    <button onClick={()=>setEditingProfFolder(null)} style={{ padding:"8px 16px", background:"none", border:`1px solid ${T.border2}`, borderRadius:8, color:T.textSub, cursor:"pointer", fontFamily:"inherit" }}>취소</button>
                    <button onClick={async ()=>{ await renameProfFolder(editingProfFolder.id,editingProfFolder.name); setEditingProfFolder(null); }} style={{ padding:"8px 18px", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:8, color:"#fff", fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>저장</button>
                  </div>
                </div>
              </div>
            )}

            {/* 안내: 교수 아이디를 학생에게 알려주세요 */}
            <div style={{ background:`${T.accent}08`, border:`1px solid ${T.accent}22`, borderRadius:12, padding:"12px 18px", marginBottom:24, display:"flex", alignItems:"center", gap:12 }}>
              <span style={{ fontSize:20 }}>💡</span>
              <div>
                <p style={{ color:T.accent, fontSize:12, fontWeight:700, marginBottom:2 }}>학생들에게 교수님의 Workend 아이디를 알려주세요</p>
                <p style={{ color:T.textSub, fontSize:11 }}>
                  교수님 아이디: <strong style={{ color:T.text, fontFamily:"monospace", fontSize:13 }}>{currentAccount?.username}</strong> — 학생이 프로젝트를 만들 때 이 아이디를 지도교수 칸에 입력하면 이 목록에 자동으로 나타납니다.
                </p>
              </div>
            </div>

            {projects.length === 0 && profFolders.length === 0 ? (
              <div style={{ textAlign:"center", padding:"64px 0", color:T.textMuted, background:T.surface, borderRadius:16, border:`1px dashed ${T.border2}` }}>
                <div style={{ fontSize:52, marginBottom:16 }}>📭</div>
                <p style={{ fontSize:16, fontWeight:700, color:T.text, marginBottom:8 }}>아직 지정된 프로젝트가 없습니다</p>
                <p style={{ fontSize:13, maxWidth:360, margin:"0 auto", lineHeight:1.6 }}>
                  학생들에게 위의 교수님 아이디를 알려주세요.<br/>학생이 프로젝트 생성 시 지도교수 아이디를 입력하면 이 화면에 자동으로 나타납니다.
                </p>
              </div>
            ) : openProfFolder ? (
              /* ── 폴더 열린 상태 ── */
              <div>
                <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:20 }}>
                  <button onClick={()=>setOpenProfFolderId(null)} style={{ background:"none", border:`1px solid ${T.border2}`, borderRadius:7, color:T.textSub, fontSize:12, cursor:"pointer", padding:"5px 10px", fontFamily:"inherit" }}>← 목록으로</button>
                  <span style={{ fontSize:22 }}>📂</span>
                  {editingProfFolder?.id === openProfFolder.id ? (
                    <input value={editingProfFolder.name} autoFocus onChange={e=>setEditingProfFolder({...editingProfFolder,name:e.target.value})}
                      onKeyDown={async e=>{if(e.key==="Enter"){ await renameProfFolder(openProfFolder.id,editingProfFolder.name); setEditingProfFolder(null); }if(e.key==="Escape")setEditingProfFolder(null);}}
                      onBlur={async ()=>{ await renameProfFolder(openProfFolder.id,editingProfFolder.name); setEditingProfFolder(null); }}
                      style={{ fontSize:18, fontWeight:700, color:T.text, background:"transparent", border:`1px solid ${T.accent}`, borderRadius:6, padding:"2px 8px", outline:"none", fontFamily:"inherit", minWidth:140 }} />
                  ) : (
                    <h2 style={{ color:T.text, fontSize:18, fontWeight:800, flex:1 }}>{openProfFolder.name}</h2>
                  )}
                  <span style={{ color:T.textMuted, fontSize:12 }}>{openProfFolderProjects.length}개</span>
                  <button onClick={()=>setEditingProfFolder({id:openProfFolder.id,name:openProfFolder.name})} style={{ padding:"5px 10px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:7, color:T.textSub, fontSize:11, cursor:"pointer", fontFamily:"inherit" }}>✏️ 이름 수정</button>
                  <button onClick={async ()=>{ if(window.confirm(`"${openProfFolder.name}" 폴더를 삭제할까요? 안의 프로젝트는 목록으로 돌아옵니다.`)) await deleteProfFolder(openProfFolder.id); }} style={{ padding:"5px 10px", background:"transparent", border:`1px solid ${T.danger}44`, borderRadius:7, color:T.danger, fontSize:11, cursor:"pointer", fontFamily:"inherit" }}>🗑 폴더 삭제</button>
                </div>

                {openProfFolderProjects.length === 0 ? (
                  <div style={{ textAlign:"center", padding:"60px 0", color:T.textMuted }}>
                    <p style={{ fontSize:36 }}>📭</p>
                    <p style={{ fontSize:13, fontWeight:700, color:T.text }}>이 폴더는 비어 있습니다</p>
                    <p style={{ fontSize:12 }}>프로젝트 카드를 드래그해서 폴더에 넣어보세요.</p>
                  </div>
                ) : (
                  <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
                    {openProfFolderProjects.map(p => <ProfProjectCard key={p.id} T={T} p={p} today={today} onOpen={setSelectedProject} onRemove={()=>removeFromProfFolder(openProfFolder.id, p.id)} showRemove profFolders={profFolders} folderAssignments={folderAssignments} onMoveToFolder={(fId, pId)=>{ if(fId) dropToProfFolder(fId, pId); else removeFromProfFolder(openProfFolder.id, pId); }} />)}
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* ── 폴더 목록 ── */}
                {profFolders.length > 0 && (
                  <div style={{ marginBottom:24 }}>
                    <p style={{ color:T.textMuted, fontSize:11, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:.5 }}>📁 과목 폴더</p>
                    <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(160px,1fr))", gap:10 }}>
                      {profFolders.map(folder => {
                        const cnt = getProjectsInFolder(folder.id).length;
                        const isOver = dragOverProfFolder===folder.id;
                        return (
                          <div key={folder.id}
                            onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect="move";setDragOverProfFolder(folder.id);}}
                            onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget))setDragOverProfFolder(null);}}
                            onDrop={e=>{e.preventDefault();e.stopPropagation();const pid=e.dataTransfer.getData("profProjectId");if(pid) dropToProfFolder(folder.id,pid);setDragOverProfFolder(null);}}
                            onClick={()=>setOpenProfFolderId(folder.id)}
                            style={{ background:isOver?`${T.accent}12`:T.surface, border:`2px ${isOver?"solid":"dashed"} ${isOver?T.accent:T.border}`, borderRadius:12, padding:"18px 14px", cursor:"pointer", transition:"all .15s", textAlign:"center", position:"relative" }}
                            onMouseEnter={e=>{if(!isOver){e.currentTarget.style.borderColor=T.accent;e.currentTarget.style.background=`${T.accent}08`;}}}
                            onMouseLeave={e=>{if(!isOver){e.currentTarget.style.borderColor=T.border;e.currentTarget.style.background=T.surface;}}}>
                            <div onClick={e=>e.stopPropagation()} style={{ position:"absolute", top:6, right:6, display:"flex", gap:3 }}>
                              <button onClick={()=>setEditingProfFolder({id:folder.id,name:folder.name})} title="이름 수정"
                                style={{ background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:11, padding:"2px 4px" }}
                                onMouseEnter={e=>e.currentTarget.style.color=T.accent} onMouseLeave={e=>e.currentTarget.style.color=T.textMuted}>✏️</button>
                              <button onClick={async ()=>{ if(window.confirm(`"${folder.name}" 폴더를 삭제할까요? 안의 프로젝트는 목록으로 돌아옵니다.`)) await deleteProfFolder(folder.id); }} title="폴더 삭제"
                                style={{ background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:11, padding:"2px 4px" }}
                                onMouseEnter={e=>e.currentTarget.style.color=T.danger} onMouseLeave={e=>e.currentTarget.style.color=T.textMuted}>✕</button>
                            </div>
                            <div style={{ fontSize:36, marginBottom:8 }}>📁</div>
                            <p style={{ color:T.text, fontSize:13, fontWeight:700, marginBottom:4, wordBreak:"break-all" }}>{folder.name}</p>
                            <p style={{ color:T.textMuted, fontSize:11 }}>{cnt}개 프로젝트</p>
                            {isOver && <p style={{ color:T.accent, fontSize:10, marginTop:4, fontWeight:700 }}>여기에 놓기</p>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                {/* 프로젝트 카드 목록 */}
              <>
                <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
                  {visibleProfProjects.map(p => (
                    <ProfProjectCard key={p.id} T={T} p={p} today={today}
                      profFolders={profFolders}
                      folderAssignments={folderAssignments}
                      onOpen={setSelectedProject}
                      onDelete={() => setConfirmDeleteId(p.id)}
                      onMoveToFolder={(fId, pId) => dropToProfFolder(fId, pId)} />
                  ))}
                </div>
              </>
              </>
            )}
          </div>
        )}
      </main>

      {/* 프로젝트 삭제 확인 모달 */}
      {confirmDeleteId && (
        <div onClick={()=>setConfirmDeleteId(null)} style={{ position:"fixed", inset:0, zIndex:3000, background:"rgba(0,0,0,.5)", display:"flex", alignItems:"center", justifyContent:"center" }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:16, padding:28, width:380, boxShadow:"0 16px 50px rgba(0,0,0,.3)" }}>
            <h3 style={{ color:T.warn, fontSize:16, fontWeight:800, marginBottom:8 }}>🔗 지도교수 연동 해제</h3>
            <p style={{ color:T.text, fontSize:13, marginBottom:8 }}>
              <strong>{projects.find(p=>p.id===confirmDeleteId)?.name}</strong>
            </p>
            <p style={{ color:T.textMuted, fontSize:12, marginBottom:6, lineHeight:1.7 }}>
              이 프로젝트에서 지도교수 연동을 해제합니다.<br/>
              <span style={{ color:T.text, fontWeight:600 }}>학생 팀의 프로젝트와 모든 데이터는 그대로 유지됩니다.</span>
            </p>
            <p style={{ color:T.textMuted, fontSize:11, marginBottom:20, padding:"8px 12px", background:`${T.warn}10`, borderRadius:8, border:`1px solid ${T.warn}33` }}>
              ℹ 연동 해제 후 교수 화면에서만 보이지 않게 됩니다.
            </p>
            <div style={{ display:"flex", gap:10 }}>
              <button onClick={()=>setConfirmDeleteId(null)} style={{ flex:1, padding:"10px 0", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:9, color:T.textSub, fontSize:13, cursor:"pointer", fontFamily:"inherit" }}>취소</button>
              <button onClick={()=>handleUnlinkProject(confirmDeleteId)} disabled={deleting}
                style={{ flex:1, padding:"10px 0", background:T.warn, border:"none", borderRadius:9, color:"#fff", fontSize:13, fontWeight:700, cursor:deleting?"default":"pointer", fontFamily:"inherit" }}>
                {deleting ? "처리 중..." : "🔗 연동 해제"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── PROFESSOR PROJECT VIEW (풍부한 분석) ─────────────────────
// 폴더 내 교수 프로젝트 카드 (간략형) — ⋮ 메뉴로 폴더 이동 지원
function ProfProjectCard({ T, p, today, onOpen, onRemove, showRemove, onDelete, profFolders = [], folderAssignments = [], onMoveToFolder }) {
  const total = p.procedures.reduce((a,pr)=>a+pr.tasks.length,0);
  const done  = p.procedures.reduce((a,pr)=>a+pr.tasks.filter(t=>t.status==="done").length,0);
  const pct   = total?Math.round(done/total*100):0;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  // 현재 속한 폴더
  const currentFolderId = folderAssignments.find(a => a.project_id === p.id)?.folder_id || null;

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false); };
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, [menuOpen]);

  return (
    <div style={{ position:"relative" }}>
      <div style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:12, padding:"14px 18px", display:"flex", alignItems:"center", gap:14, cursor:"pointer" }}
        onClick={()=>onOpen(p)}
        onMouseEnter={e=>e.currentTarget.style.borderColor=T.accent}
        onMouseLeave={e=>e.currentTarget.style.borderColor=T.border}>
        <div style={{ flex:1 }}>
          <p style={{ color:T.text, fontSize:14, fontWeight:700, marginBottom:3 }}>{p.name}</p>
          <p style={{ color:T.textMuted, fontSize:11 }}>{p.topic||"대주제 미설정"} · {p.members.length}명</p>
          <div style={{ background:T.border, borderRadius:100, height:4, marginTop:6, overflow:"hidden", maxWidth:200 }}>
            <div style={{ width:`${pct}%`, height:"100%", background:`linear-gradient(90deg,${T.accent},${T.accentSub})`, borderRadius:100 }} />
          </div>
        </div>
        <span style={{ color:T.textMuted, fontSize:11, whiteSpace:"nowrap" }}>{pct}% · {done}/{total}</span>
        <button onClick={e=>{e.stopPropagation();onOpen(p);}} style={{ padding:"5px 12px", background:`${T.accent}12`, border:`1px solid ${T.accent}33`, borderRadius:7, color:T.accent, fontSize:11, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>분석 →</button>
        {/* ⋮ 메뉴 버튼 */}
        <div ref={menuRef} style={{ position:"relative" }} onClick={e=>e.stopPropagation()}>
          <button onClick={e=>{e.stopPropagation();setMenuOpen(v=>!v);}}
            style={{ width:28, height:28, background:menuOpen?T.surfaceHover:"transparent", border:"none", borderRadius:6, color:T.textMuted, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", fontSize:16 }}
            onMouseEnter={e=>e.currentTarget.style.background=T.surfaceHover}
            onMouseLeave={e=>{if(!menuOpen)e.currentTarget.style.background="transparent";}}>⋮</button>
          {menuOpen && (
            <div style={{ position:"absolute", right:0, top:32, zIndex:50, background:T.surface, border:`1px solid ${T.border}`, borderRadius:10, boxShadow:"0 8px 32px rgba(0,0,0,.2)", minWidth:180, overflow:"hidden" }}>
              {profFolders.length > 0 && (
                <>
                  <div style={{ padding:"8px 14px 4px", color:T.textMuted, fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:.5 }}>폴더로 이동</div>
                  {profFolders.map(f => {
                    const inThis = f.id === currentFolderId;
                    return (
                      <button key={f.id} onClick={e=>{ e.stopPropagation(); e.nativeEvent?.stopImmediatePropagation(); if(onMoveToFolder) onMoveToFolder(inThis?null:f.id, p.id); setMenuOpen(false); }}
                        style={{ width:"100%", padding:"8px 14px", background:inThis?`${T.accent}10`:"transparent", border:"none", textAlign:"left", color:inThis?T.accent:T.text, fontSize:12, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:8 }}
                        onMouseEnter={e=>e.currentTarget.style.background=`${T.accent}10`}
                        onMouseLeave={e=>e.currentTarget.style.background=inThis?`${T.accent}10`:"transparent"}>
                        <span>📁</span> {f.name} {inThis?"✓":""}
                      </button>
                    );
                  })}
                  <div style={{ height:1, background:T.border, margin:"4px 0" }} />
                </>
              )}
              {showRemove && (
                <button onClick={()=>{ if(onRemove) onRemove(); setMenuOpen(false); }}
                  style={{ width:"100%", padding:"8px 14px", background:"transparent", border:"none", textAlign:"left", color:T.danger, fontSize:12, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:8 }}
                  onMouseEnter={e=>e.currentTarget.style.background=`${T.danger}10`}
                  onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                  <span>✕</span> 폴더에서 꺼내기
                </button>
              )}
              {onDelete && (
                <>
                  <div style={{ height:1, background:T.border, margin:"4px 0" }} />
                  <button onClick={()=>{ if(onDelete) onDelete(); setMenuOpen(false); }}
                    style={{ width:"100%", padding:"8px 14px", background:"transparent", border:"none", textAlign:"left", color:T.warn, fontSize:12, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:8 }}
                    onMouseEnter={e=>e.currentTarget.style.background=`${T.warn}10`}
                    onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                    <span>🔗</span> 지도교수 연동 해제
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ProfessorProjectView({ T, project, onBack }) {
  const stats = useMemo(() => calcContribStats(project), [project]);
  const today = new Date().toISOString().slice(0, 10);
  const total = project.procedures.reduce((a,s)=>a+s.tasks.length,0);
  const done  = project.procedures.reduce((a,s)=>a+s.tasks.filter(t=>t.status==="done").length,0);
  const pct   = total?Math.round(done/total*100):0;
  const overdueTotal = project.procedures.flatMap(p=>p.tasks).filter(t=>t.status!=="done"&&t.deadline&&t.deadline<today).length;
  const maxScore = Math.max(...stats.map(s=>s.totalScore), 1);

  // 재작업 팝업 상태 { name, tasks:[{title,count}] }
  const [reworkPopup, setReworkPopup] = useState(null);

  // 토글 상태 — 절차별 담당 분석
  const [openProcs, setOpenProcs] = useState({});
  // 추가 지표 토글
  const [showExtra, setShowExtra] = useState(false);

  return (
    <div>
      {/* 헤더 — 열람 전용 뱃지 제거 */}
      <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:24 }}>
        <button onClick={onBack} style={{ padding:"6px 12px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8, color:T.textSub, fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>← 목록</button>
        <div style={{ flex:1 }}>
          <h1 style={{ color:T.text, fontSize:22, fontWeight:800, marginBottom:2 }}>{project.name}</h1>
          <p style={{ color:T.textMuted, fontSize:12 }}>{project.topic||""} · {project.startDate||"?"} ~ {project.endDate||"?"} · 팀원 {project.members.length}명</p>
        </div>
      </div>

      {/* 요약 카드 2개 (전체 작업 + 완료) */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:16 }}>
        {[
          ["전체 작업", total, T.accent, "📋"],
          ["완료", done, T.success, "✅"],
        ].map(([l,v,c,ic])=>(
          <div key={l} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:12, padding:"14px 16px", textAlign:"center" }}>
            <div style={{ fontSize:20, marginBottom:5 }}>{ic}</div>
            <div style={{ fontSize:20, fontWeight:900, color:c, marginBottom:2 }}>{v}</div>
            <div style={{ ...SS.t11, color:T.textMuted }}>{l}</div>
          </div>
        ))}
      </div>

      {/* 완료율 + 기한 초과 (2개 — 위 카드 아래에) */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:24 }}>
        {[
          [`완료율`, `${pct}%`, pctColor(pct,T), "📈"],
          ["기한 초과", overdueTotal, overdueTotal>0?T.danger:T.success, overdueTotal>0?"⚠️":"✨"],
        ].map(([l,v,c,ic])=>(
          <div key={l} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:12, padding:"12px 16px", display:"flex", alignItems:"center", gap:12 }}>
            <span style={{ fontSize:18 }}>{ic}</span>
            <div>
              <div style={{ fontSize:16, fontWeight:900, color:c }}>{v}</div>
              <div style={{ ...SS.t11, color:T.textMuted }}>{l}</div>
            </div>
          </div>
        ))}
      </div>

      {/* 팀원 종합 비교표 */}
      <div style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:14, padding:"18px 22px", marginBottom:16 }}>
        <h2 style={{ color:T.text, fontSize:14, fontWeight:800, marginBottom:14 }}>📋 팀원 종합 비교표</h2>
        <div style={{ overflowX:"auto" }}>
          <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12 }}>
            <thead>
              <tr style={{ borderBottom:`2px solid ${T.border}` }}>
                {["이름","역할","담당","완료율","활동","마감준수율","소통","전문성","품질","종합점수","기한초과","재작업","댓글","파일"].map(h=>(
                  <th key={h} style={{ padding:"7px 10px", color:T.textMuted, fontWeight:700, textAlign:"left", whiteSpace:"nowrap" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...stats].sort((a,b)=>b.totalScore-a.totalScore).map((s,i)=>{
                const mr = s.member.memberRoles||{};
                const roleLabel = mr.lead?.name||(mr.support1?.name?"서포트":"—");
                return (
                  <tr key={s.member.id} style={{ borderBottom:`1px solid ${T.border}`, background:i%2===0?"transparent":`${T.border}22` }}>
                    <td style={{ padding:"9px 10px" }}>
                      <div style={{ display:"flex", alignItems:"center", gap:7 }}>
                        <div style={{ width:22,height:22,borderRadius:"50%",background:s.avatarColor,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontSize:9,fontWeight:700 }}>{s.member.name[0]}</div>
                        <span style={{ color:T.text, fontWeight:600 }}>{s.member.name}</span>
                      </div>
                    </td>
                    <td style={{ padding:"9px 10px" }}>
                      <span style={{ fontSize:10, padding:"1px 6px", borderRadius:100, background:`${T.accent}12`, color:T.accent, fontWeight:600 }}>{roleLabel}</span>
                    </td>
                    <td style={{ padding:"9px 10px", color:T.textSub }}>{s.total}</td>
                    <td style={{ padding:"9px 10px" }}>
                      <span style={{ padding:"2px 7px", borderRadius:100, fontSize:11, fontWeight:700, background:pctBg(s.completionRate,T), color:pctColor(s.completionRate,T) }}>{s.completionRate}%</span>
                    </td>
                    <td style={{ padding:"9px 10px", color:T.accent, ...SS.w700 }}>{s.activityScore}</td>
                    <td style={{ padding:"9px 10px", color:T.accent, ...SS.w700 }}>{s.scheduleScore}</td>
                    <td style={{ padding:"9px 10px", color:T.accent, ...SS.w700 }}>{s.communicationScore}</td>
                    <td style={{ padding:"9px 10px", color:T.accent, ...SS.w700 }}>{s.qualityScore}</td>
                    <td style={{ padding:"9px 10px", color:T.accent, ...SS.w700 }}>{s.workQualityScore ?? "-"}</td>
                    <td style={{ padding:"9px 10px" }}>
                      <span style={{ padding:"2px 9px", borderRadius:100, fontSize:13, fontWeight:900, background:`${T.accent}15`, color:T.accent }}>{s.totalScore}</span>
                    </td>
                    <td style={{ padding:"9px 10px", color:s.overdue>0?T.danger:T.textMuted, fontWeight:s.overdue>0?700:400 }}>{s.overdue}</td>
                    <td style={{ padding:"9px 10px" }}>
                      {s.totalRework > 0 ? (
                        <button onClick={()=>setReworkPopup({ name: s.member.name, tasks: s.reworkedTasks||[] })}
                          style={{ background:"none", border:"none", cursor:"pointer", padding:0, fontFamily:"inherit" }}>
                          <span style={{ color:T.warn, fontWeight:700, borderBottom:`1px dashed ${T.warn}`, fontSize:12 }}>
                            🔄 {s.totalRework}회
                          </span>
                        </button>
                      ) : (
                        <span style={{ color:T.textMuted }}>0</span>
                      )}
                    </td>
                    <td style={{ padding:"9px 10px", color:T.textSub }}>{s.commentCount}</td>
                    <td style={{ padding:"9px 10px", color:T.textSub }}>{s.fileCount}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p style={{ color:T.textMuted, fontSize:10, marginTop:12, lineHeight:1.6 }}>
          * 활동=완료작업×중요도×역할가중치 · 마감준수율=기한내완료÷전체(10점) · 소통=피드백채택×2+댓글×0.5+지원완료×1.5 · 전문성=절차가중치×작업가중치÷(1+재작업) · 품질=Σ[1/(1+재작업)]+채택피드백수
        </p>
      </div>

      {/* 기여도 종합 랭킹 (전체 너비) */}
      <div style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:14, padding:"18px 22px", marginBottom:16 }}>
        <h2 style={{ color:T.text, fontSize:14, fontWeight:800, marginBottom:14 }}>🏆 기여도 종합 랭킹</h2>
        {[...stats].sort((a,b)=>b.totalScore-a.totalScore).map((s,rank)=>(
          <div key={s.member.id} style={{ marginBottom:12 }}>
            <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:3 }}>
              <span style={{ fontSize:13, fontWeight:900, color:rank===0?"#f59e0b":rank===1?"#94a3b8":rank===2?"#b45309":T.textMuted, minWidth:20 }}>
                {["🥇","🥈","🥉"][rank] ?? `#${rank+1}`}
              </span>
              <div style={{ width:24,height:24,borderRadius:"50%",background:s.avatarColor,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontSize:10,fontWeight:700 }}>{s.member.name[0]}</div>
              <span style={{ color:T.text, fontSize:12, fontWeight:700, flex:1 }}>{s.member.name}</span>
              <span style={{ color:T.accent, fontSize:13, fontWeight:900 }}>{s.totalScore}점</span>
            </div>
            <div style={{ background:T.border, borderRadius:100, height:7, overflow:"hidden", marginLeft:52 }}>
              <div style={{ width:`${(s.totalScore/maxScore)*100}%`, height:"100%",
                background:rank===0?"linear-gradient(90deg,#f59e0b,#fbbf24)":`linear-gradient(90deg,${T.accent},${T.accentSub})`,
                borderRadius:100 }} />
            </div>
            <div style={{ display:"flex", gap:8, marginLeft:52, marginTop:3, flexWrap:"wrap", alignItems:"center" }}>
              {[["활동",s.activityScore],["마감준수율",s.scheduleScore],["소통",s.communicationScore],["전문성",s.qualityScore],["품질",s.workQualityScore]].map(([l,v])=>(
                <span key={l} style={{ fontSize:9, color:T.textMuted }}>{l} <strong style={{ color:T.text }}>{v}</strong></span>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* 추가 지표 (토글) */}
      <button onClick={()=>setShowExtra(v=>!v)}
        style={{ width:"100%", padding:"12px", background:T.surface, border:`1px solid ${T.border}`, borderRadius:12, color:T.textSub, fontSize:13, fontWeight:700, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", justifyContent:"center", gap:8, marginBottom:showExtra?12:0 }}>
        {showExtra?"▲":"▼"} 추가 분석 지표 {showExtra?"접기":"펼치기"}
      </button>
      {showExtra && (
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16, marginBottom:16 }}>
          {/* 작업 부담 분포 */}
          <div style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:14, padding:"18px 22px" }}>
            <h2 style={{ color:T.text, fontSize:14, fontWeight:800, marginBottom:6 }}>📊 작업 부담 분포</h2>
            <p style={{ color:T.textMuted, fontSize:11, marginBottom:14 }}>각 팀원의 작업 상태 현황</p>
            {stats.map(s => (
              <div key={s.member.id} style={{ marginBottom:12 }}>
                <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:4 }}>
                  <div style={{ width:20,height:20,borderRadius:"50%",background:s.avatarColor,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontSize:9,fontWeight:700,flexShrink:0 }}>{s.member.name[0]}</div>
                  <span style={{ color:T.text, fontSize:12, fontWeight:600, flex:1 }}>{s.member.name}</span>
                  <span style={{ color:T.textMuted, fontSize:10 }}>{s.total}개 담당</span>
                </div>
                {s.total > 0 && (
                  <div style={{ display:"flex", height:14, borderRadius:100, overflow:"hidden", marginLeft:28, background:T.border }}>
                    {[[s.done,T.success,"완료"],[s.doing,T.warn,"진행중"],[s.total-s.done-s.doing,"#94a3b8","미진행"]].filter(([v])=>v>0).map(([v,c,l])=>(
                      <div key={l} title={`${l}: ${v}개`} style={{ width:`${v/s.total*100}%`, background:c, height:"100%" }} />
                    ))}
                  </div>
                )}
                <div style={{ display:"flex", gap:10, marginLeft:28, marginTop:3 }}>
                  {[[s.done,T.success,"완료"],[s.doing,T.warn,"진행중"],[s.total-s.done-s.doing,"#94a3b8","미진행"]].map(([v,c,l])=>(
                    <span key={l} style={{ fontSize:9, color:c }}>● {l} {v}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* 절차별 담당 분석 (토글) */}
          <div style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:14, padding:"18px 22px" }}>
            <h2 style={{ color:T.text, fontSize:14, fontWeight:800, marginBottom:14 }}>🔀 절차별 담당 분석</h2>
            {project.procedures.map(proc => {
              const procTasks = proc.tasks;
              const contributors = project.members.map(m => ({
                name: m.name, color: `hsl(${(project.members.indexOf(m)*57+200)%360},60%,52%)`,
                count: procTasks.filter(t=>t.memberId===m.id).length,
                done:  procTasks.filter(t=>t.memberId===m.id&&t.status==="done").length,
              })).filter(c=>c.count>0);
              const isOpen = openProcs[proc.id] !== false;
              return (
                <div key={proc.id} style={{ marginBottom:8 }}>
                  <button onClick={()=>setOpenProcs(p=>({...p,[proc.id]:!isOpen}))}
                    style={{ width:"100%", display:"flex", alignItems:"center", gap:8, padding:"8px 10px", background:T.surfaceHover, border:`1px solid ${T.border}`, borderRadius:8, cursor:"pointer", fontFamily:"inherit" }}>
                    <span style={{ fontSize:16 }}>{proc.icon||"📋"}</span>
                    <span style={{ color:T.text, fontSize:12, fontWeight:700, flex:1, textAlign:"left" }}>{proc.name}</span>
                    <span style={{ color:T.textMuted, fontSize:10 }}>{procTasks.length}개 작업</span>
                    <span style={{ color:T.textMuted, fontSize:10 }}>{isOpen?"▲":"▼"}</span>
                  </button>
                  {isOpen && contributors.map(c=>(
                    <div key={c.name} style={{ display:"flex", alignItems:"center", gap:8, padding:"5px 10px 5px 36px" }}>
                      <div style={{ width:14,height:14,borderRadius:"50%",background:c.color,flexShrink:0 }} />
                      <span style={{ color:T.text, fontSize:11, flex:1 }}>{c.name}</span>
                      <span style={{ color:T.textMuted, fontSize:10 }}>{c.done}/{c.count}</span>
                    </div>
                  ))}
                  {isOpen && contributors.length===0 && (
                    <p style={{ color:T.textMuted, fontSize:10, padding:"4px 10px 4px 36px" }}>담당자 없음</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 재작업 목록 팝업 */}
      {reworkPopup && (
        <div onClick={()=>setReworkPopup(null)}
          style={{ position:"fixed", inset:0, zIndex:500, background:"rgba(0,0,0,.45)", display:"flex", alignItems:"center", justifyContent:"center" }}>
          <div onClick={e=>e.stopPropagation()}
            style={{ background:T.surface, border:`1px solid ${T.warn}55`, borderRadius:14, padding:24, width:360, boxShadow:"0 16px 50px rgba(0,0,0,.3)" }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:14 }}>
              <h3 style={{ color:T.warn, fontSize:15, fontWeight:800 }}>🔄 {reworkPopup.name}의 재작업 내역</h3>
              <button onClick={()=>setReworkPopup(null)}
                style={{ background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:18 }}>×</button>
            </div>
            {reworkPopup.tasks.length > 0 ? (
              <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                {reworkPopup.tasks.map((r,i)=>(
                  <div key={i} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 14px", background:`${T.warn}08`, border:`1px solid ${T.warn}33`, borderRadius:9 }}>
                    <span style={{ fontSize:16, flexShrink:0 }}>🔄</span>
                    <span style={{ fontSize:13, flex:1, color:T.text }}>{r.title}</span>
                    <span style={{ fontSize:11, fontWeight:700, color:T.warn, padding:"2px 9px", borderRadius:100, background:`${T.warn}15`, flexShrink:0 }}>{r.count}회</span>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color:T.textMuted, fontSize:13, textAlign:"center", padding:"16px 0" }}>재작업 기록이 없습니다.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── PROJECTS LIST ───────────────────────────────────────
// ─── 튜토리얼 컴포넌트 ───────────────────────────────────────────
const TUTORIAL_STEPS = [
  {
    icon: "👋",
    title: "Workend에 오신 걸 환영합니다",
    desc: "Workend는 팀 프로젝트를 처음부터 끝까지 관리할 수 있는 협업 도구입니다.\n학생과 교수 모두 계정을 만들어 함께 사용할 수 있습니다.",
    tips: ["학생 계정: 프로젝트 생성·관리·작업 수행", "교수 계정: 담당 프로젝트 열람 및 기여도 분석"],
    img: null,
  },
  {
    icon: "🆕",
    title: "STEP 1 — 프로젝트 만들기",
    desc: "오른쪽 상단 '+ 새 프로젝트' 버튼을 눌러 팀 프로젝트를 생성하세요.\n5단계 설정(팀원 초대 → 이름 → 대주제 → 절차 → 역할)을 완료하면 프로젝트가 만들어집니다.",
    tips: [
      "팀원은 이메일로 검색해서 초대할 수 있습니다",
      "과목명을 입력하면 지도교수 화면에 자동 분류됩니다",
      "절차(예: 자료조사 → 설계 → 개발)를 미리 설정하면 작업 관리가 쉬워집니다",
    ],
    img: null,
  },
  {
    icon: "✅",
    title: "STEP 2 — 작업 관리",
    desc: "프로젝트 내 '작업 관리' 탭에서 절차별 작업을 만들고 담당자·마감일을 지정하세요.\n흐름도 뷰와 간트 차트로 전체 진행 상황을 한눈에 파악할 수 있습니다.",
    tips: [
      "작업 카드를 클릭하면 노트·파일·댓글을 남길 수 있습니다",
      "댓글에 피드백 채택 기능으로 소통 점수가 쌓입니다",
      "🤝 지원 요청으로 다른 팀원에게 도움을 요청할 수 있습니다",
    ],
    img: null,
  },
  {
    icon: "🗓",
    title: "STEP 3 — 스케줄 & 회의 조율",
    desc: "'스케줄' 탭에서 작업과 일정을 캘린더로 확인하고, '회의 조율' 탭에서 팀원 모두의 가능한 시간을 찾아보세요.",
    tips: [
      "메인 화면 상단 시간표 버튼으로 에브리타임 시간표를 업로드하면 회의 조율에 자동 반영됩니다",
      "캘린더에서 📌 일반 일정(정기회의 등)을 추가할 수 있습니다",
      "다른 프로젝트의 확정 회의 시간은 자동으로 차단됩니다",
    ],
    img: null,
  },
  {
    icon: "📊",
    title: "STEP 4 — 기여도 분석",
    desc: "'기여도' 탭에서 팀원별 활동·일정·소통·전문성 점수를 확인하세요.\n교수 계정에서도 동일한 분석 화면을 열람할 수 있습니다.",
    tips: [
      "활동 점수: 완료 작업 × 중요도 × 역할 가중치",
      "소통 점수: 피드백 채택 × 2 + 댓글 × 0.5 + 지원 완료 × 1.5",
      "전문성 점수: 절차 가중치 × 작업 가중치 ÷ (1 + 재작업 횟수)",
    ],
    img: null,
  },
  {
    icon: "👨‍🏫",
    title: "교수 계정 사용법",
    desc: "교수 계정으로 로그인하면 담당 프로젝트들을 과목별로 정리하고 팀별 기여도를 분석할 수 있습니다.",
    tips: [
      "학생이 프로젝트 생성 시 과목명 + 지도교수를 지정하면 교수 화면에 자동 분류됩니다",
      "프로젝트 카드 ⋮ 메뉴에서 폴더 이동 및 삭제가 가능합니다",
      "팀원 종합 비교표로 개별 기여도를 한 번에 비교할 수 있습니다",
    ],
    img: null,
  },
];

function TutorialModal({ T, onClose }) {
  const [step, setStep] = useState(0);
  const s = TUTORIAL_STEPS[step];
  const isLast = step === TUTORIAL_STEPS.length - 1;

  return (
    <div onClick={onClose} style={{ position:"fixed", inset:0, zIndex:4000, background:"rgba(0,0,0,.55)", display:"flex", alignItems:"center", justifyContent:"center", padding:20 }}>
      <div onClick={e=>e.stopPropagation()}
        style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:20, width:"100%", maxWidth:560, boxShadow:"0 24px 80px rgba(0,0,0,.4)", overflow:"hidden" }}>
        {/* 진행 바 */}
        <div style={{ height:3, background:T.border }}>
          <div style={{ height:"100%", width:`${((step+1)/TUTORIAL_STEPS.length)*100}%`, background:`linear-gradient(90deg,${T.accent},${T.accentSub})`, transition:"width .3s" }} />
        </div>

        <div style={{ padding:"28px 32px" }}>
          {/* 아이콘 + 제목 */}
          <div style={{ display:"flex", alignItems:"center", gap:14, marginBottom:16 }}>
            <span style={{ fontSize:36, lineHeight:1 }}>{s.icon}</span>
            <div>
              <p style={{ color:T.textMuted, fontSize:11, marginBottom:3 }}>STEP {step+1} / {TUTORIAL_STEPS.length}</p>
              <h2 style={{ color:T.text, fontSize:18, fontWeight:800 }}>{s.title}</h2>
            </div>
          </div>

          {/* 설명 */}
          <p style={{ color:T.textSub, fontSize:13, lineHeight:1.8, marginBottom:18, whiteSpace:"pre-line" }}>{s.desc}</p>

          {/* 팁 목록 */}
          <div style={{ background:`${T.accent}08`, border:`1px solid ${T.accent}22`, borderRadius:12, padding:"14px 18px", marginBottom:24 }}>
            <p style={{ color:T.accent, fontSize:11, fontWeight:700, marginBottom:8 }}>💡 핵심 포인트</p>
            {s.tips.map((tip,i)=>(
              <div key={i} style={{ display:"flex", gap:8, marginBottom:i<s.tips.length-1?6:0 }}>
                <span style={{ color:T.accent, fontSize:12, flexShrink:0 }}>▸</span>
                <p style={{ color:T.text, fontSize:12, lineHeight:1.6 }}>{tip}</p>
              </div>
            ))}
          </div>

          {/* 버튼 */}
          <div style={{ display:"flex", gap:10, alignItems:"center" }}>
            <button onClick={onClose} style={{ padding:"8px 16px", background:"transparent", border:`1px solid ${T.border2}`, borderRadius:9, color:T.textMuted, fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>닫기</button>
            <div style={{ flex:1, display:"flex", justifyContent:"center", gap:6 }}>
              {TUTORIAL_STEPS.map((_,i)=>(
                <button key={i} onClick={()=>setStep(i)}
                  style={{ width:i===step?20:8, height:8, borderRadius:100, background:i===step?T.accent:T.border2, border:"none", cursor:"pointer", transition:"all .2s", padding:0 }} />
              ))}
            </div>
            <div style={{ display:"flex", gap:8 }}>
              {step>0&&<button onClick={()=>setStep(s=>s-1)} style={{ padding:"8px 16px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:9, color:T.textSub, fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>← 이전</button>}
              {isLast
                ? <button onClick={onClose} style={{ padding:"8px 20px", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:9, color:"#fff", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>시작하기 🚀</button>
                : <button onClick={()=>setStep(s=>s+1)} style={{ padding:"8px 20px", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:9, color:"#fff", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>다음 →</button>
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProjectsScreen({ T, dark, setDark, projects, loginName, currentAccount, toast, onOpen, onNew, onDelete, notify, onJoinByCode, onJoinRealtimeDraft, onLogout, onGoHome, notifications, onClearNotif, onAddNotif, sideCollapsed, onSideCollapse, drafts, onDeleteDraft, onResumeDraft, onOpenProfile, lang, setLang, onGlobalTimetable, onNewFolder }) {
  const [showTutorial, setShowTutorial] = useState(false);
  const sideW = sideCollapsed ? 60 : 220;
  const [joinCode, setJoinCode]   = useState("");
  const [joiningErr, setJoiningErr] = useState("");
  const [joining, setJoining]     = useState(false);
  const [mainTab, setMainTab]     = useState("projects");
  const [triggerCompose, setTriggerCompose] = useState(0); // 쪽지 작성 트리거

  // ── 폴더 (localStorage 기반, 윈도우 폴더 방식)
  const FOLDER_KEY = `workend_folders_${currentAccount?.id || "guest"}`;
  const [folders, setFolders] = useState(() => { try { return JSON.parse(localStorage.getItem(FOLDER_KEY)||"[]"); } catch { return []; } });
  const [openFolderId, setOpenFolderId]   = useState(null); // 현재 열린 폴더 id
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [editingFolder,  setEditingFolder]  = useState(null); // 편집 중인 폴더 {id, name}
  const [dragOverFolder, setDragOverFolder] = useState(null);

  const saveFolders = f => { setFolders(f); try { localStorage.setItem(FOLDER_KEY, JSON.stringify(f)); } catch {} };
  const createFolder = () => {
    if (!newFolderName.trim()) return;
    saveFolders([...folders, { id: Date.now()+"", name: newFolderName.trim(), projectIds: [] }]);
    setNewFolderName(""); setShowNewFolder(false);
  };
  const dropToFolder = (fId, pId, oldFId) => {
    // oldFId가 있으면 기존 폴더에서 제거 + 새 폴더에 추가를 한 번의 saveFolders로 원자적 처리
    const updated = folders.map(f => {
      if (f.id === oldFId) return { ...f, projectIds: f.projectIds.filter(id => id !== pId) };
      if (f.id === fId)    return { ...f, projectIds: [...new Set([...f.projectIds, pId])] };
      return f;
    });
    saveFolders(updated);
  };
  const removeFromFolder = (fId, pId) => saveFolders(folders.map(f => f.id===fId ? { ...f, projectIds: f.projectIds.filter(id=>id!==pId) } : f));
  const deleteFolder   = (fId) => { saveFolders(folders.filter(f=>f.id!==fId)); if (openFolderId===fId) setOpenFolderId(null); };
  const renameFolder   = (fId, name) => saveFolders(folders.map(f=>f.id===fId?{...f,name}:f));

  // 폴더에 속한 프로젝트 id 집합 (메인 목록에서 숨김)
  const allFolderProjectIds = new Set(folders.flatMap(f => f.projectIds));
  // 현재 열린 폴더
  const openFolder = folders.find(f => f.id === openFolderId);
  // 열린 폴더의 프로젝트
  const openFolderProjects = openFolder ? projects.filter(p => openFolder.projectIds.includes(p.id)) : [];
  // 메인 목록에 보일 프로젝트 (폴더에 없는 것만)
  const visibleProjects = projects.filter(p => !allFolderProjectIds.has(p.id));
  const [rtCode, setRtCode]       = useState("");
  const [rtJoining, setRtJoining] = useState(false);
  const [rtErr, setRtErr]         = useState("");
  const [joinMenu, setJoinMenu]   = useState(false);  // 드롭다운 표시
  const [joinMode, setJoinMode]   = useState(null);   // "invite" | "collab"

  const handleJoin = async () => {
    if (!joinCode.trim()) return;
    setJoiningErr(""); setJoining(true);
    try { await onJoinByCode(joinCode.trim()); setJoinCode(""); setJoinMenu(false); }
    catch (e) { setJoiningErr(e.message || "참여 실패"); }
    finally { setJoining(false); }
  };

  const handleRtJoin = async () => {
    if (!rtCode.trim() || !onJoinRealtimeDraft) return;
    setRtErr(""); setRtJoining(true);
    try { await onJoinRealtimeDraft(rtCode.trim()); setJoinMenu(false); }
    catch (e) { setRtErr(e.message || "참가 실패"); }
    finally { setRtJoining(false); }
  };

  // 드롭다운 외부 클릭 시 닫기
  useEffect(() => {
    if (!joinMenu) return;
    const handler = (e) => {
      if (!e.target.closest("[data-join-menu]")) setJoinMenu(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [joinMenu]);

  // 전체 프로젝트에서 내 작업 수집
  const allMyTasks = projects.flatMap(proj => {
    const me = proj.members.find(m => m.name === loginName || m.accountId === currentAccount?.id);
    return proj.procedures.flatMap(proc =>
      proc.tasks.filter(t => t.memberId === me?.id || t.memberName === loginName)
        .map(t => ({ ...t, procName: proc.name, procIcon: proc.icon, projectName: proj.name, projectId: proj.id }))
    );
  });
  const myByStatus = {
    todo: allMyTasks.filter(t => t.status === "todo"),
    doing: allMyTasks.filter(t => t.status === "doing"),
    done: allMyTasks.filter(t => t.status === "done"),
  };
  const todayStr = new Date().toISOString().slice(0, 10);
  const overdue = allMyTasks.filter(t => t.deadline && t.deadline < todayStr && t.status !== "done");

  return (
    <div style={{ minHeight: "100vh", background: T.bg, display: "flex", fontFamily: "'Pretendard','Apple SD Gothic Neo',sans-serif" }}>
      <Toast T={T} toast={toast} />
      <Sidebar T={T} dark={dark} setDark={setDark} loginName={loginName} currentAccount={currentAccount}
        activeItem={mainTab} notifications={notifications} onClearNotif={onClearNotif} onAddNotif={onAddNotif}
        collapsed={sideCollapsed} onCollapse={onSideCollapse}
        triggerCompose={triggerCompose}
        items={[
          { id: "projects", icon: "🏠", label: "프로젝트 목록" },
          { id: "mytasks",  icon: "🙋", label: "내 전체 작업" },
          { id: "mailbox",  icon: "📬", label: "알림 & 쪽지" },
        ]}
        onItemClick={setMainTab}
        onLogout={onLogout} onGoHome={onGoHome || (() => {})} />
      <div style={{ marginLeft: sideW, flex: 1, padding: "32px 36px", minWidth: 0, overflowX: "hidden", transition: "margin-left .2s cubic-bezier(.4,0,.2,1)" }}>
        {mainTab === "projects" ? (<>
        <div style={{ display:"flex", alignItems:"center", justifyContent: "space-between", marginBottom: 28 }}>
          <div>
            <h1 style={{ color: T.text, fontSize: 26, fontWeight: 800, marginBottom: 4 }}>프로젝트 목록</h1>
            <p style={{ color:T.textSub, fontSize:13 }}>총 {projects.length}개의 프로젝트</p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {/* 참여하기 드롭다운 */}
            <div style={{ position: "relative" }} data-join-menu="true">
              <button onClick={() => { setJoinMenu(v => !v); setJoinMode(null); setJoiningErr(""); setRtErr(""); }}
                style={{ display:"flex", alignItems:"center", gap:6, padding:"9px 16px", background:T.surface, border:`1px solid ${T.border2}`, borderRadius:9, color:T.textSub, fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"inherit" }}>
                🔗 참여하기 <span style={{ fontSize:10 }}>{joinMenu ? "▲" : "▼"}</span>
              </button>
              {joinMenu && (
                <div style={{ position:"absolute", right:0, top:"calc(100% + 6px)", zIndex:200, background:T.surface, border:`1px solid ${T.border}`, borderRadius:12, boxShadow:"0 8px 32px rgba(0,0,0,.18)", minWidth:220, overflow:"hidden" }}>
                  {/* 메뉴 항목 */}
                  {joinMode === null && (<>
                    <button onClick={() => setJoinMode("invite")}
                      style={{ width:"100%", padding:"13px 16px", background:"transparent", border:"none", borderBottom:`1px solid ${T.border}`, color:T.text, fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"inherit", textAlign:"left", display:"flex", alignItems:"center", gap:10 }}
                      onMouseEnter={e=>e.currentTarget.style.background=T.surfaceHover}
                      onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                      <span style={{ fontSize:18 }}>🔗</span>
                      <div>
                        <p style={{ margin:0, fontSize:13, fontWeight:700 }}>초대 코드로 참여</p>
                        <p style={{ margin:0, fontSize:11, color:T.textMuted }}>완성된 프로젝트에 합류</p>
                      </div>
                    </button>
                    <button onClick={() => setJoinMode("collab")}
                      style={{ width:"100%", padding:"13px 16px", background:"transparent", border:"none", color:T.text, fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"inherit", textAlign:"left", display:"flex", alignItems:"center", gap:10 }}
                      onMouseEnter={e=>e.currentTarget.style.background=T.surfaceHover}
                      onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                      <span style={{ fontSize:18 }}>🤝</span>
                      <div>
                        <p style={{ margin:0, fontSize:13, fontWeight:700 }}>공동 설정 참가</p>
                        <p style={{ margin:0, fontSize:11, color:T.textMuted }}>팀장과 함께 프로젝트 설정</p>
                      </div>
                    </button>
                  </>)}
                  {/* 초대 코드 입력 */}
                  {joinMode === "invite" && (
                    <div style={{ padding:"16px" }}>
                      <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:12 }}>
                        <button onClick={() => setJoinMode(null)} style={{ background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:16 }}>←</button>
                        <p style={{ color:T.text, fontSize:13, fontWeight:700 }}>🔗 초대 코드로 참여</p>
                      </div>
                      <input value={joinCode} onChange={e => { setJoinCode(e.target.value.toUpperCase()); setJoiningErr(""); }}
                        onKeyDown={e => e.key === "Enter" && handleJoin()}
                        placeholder="초대 코드 6자리 (예: AB3X7Z)"
                        style={{ width:"100%", padding:"9px 12px", background:T.surfaceHover, border:`1px solid ${joiningErr ? T.danger : T.border2}`, borderRadius:8, color:T.text, fontSize:13, outline:"none", fontFamily:"inherit", letterSpacing:3, fontWeight:700, boxSizing:"border-box", marginBottom:8 }} />
                      {joiningErr && <p style={{ color:T.danger, fontSize:11, marginBottom:8 }}>❌ {joiningErr}</p>}
                      <button onClick={handleJoin} disabled={!joinCode.trim() || joining}
                        style={{ width:"100%", padding:"9px 0", background:joinCode.trim() ? T.accent : T.border2, border:"none", borderRadius:8, color:joinCode.trim() ? "#fff" : T.textMuted, fontSize:13, fontWeight:700, cursor:joinCode.trim() ? "pointer" : "default", fontFamily:"inherit" }}>
                        {joining ? "참여 중..." : "참여하기"}
                      </button>
                    </div>
                  )}
                  {/* 공동 설정 참가 */}
                  {joinMode === "collab" && (
                    <div style={{ padding:"16px" }}>
                      <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:8 }}>
                        <button onClick={() => setJoinMode(null)} style={{ background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:16 }}>←</button>
                        <p style={{ color:T.text, fontSize:13, fontWeight:700 }}>🤝 공동 설정 참가</p>
                        <span style={{ fontSize:9, padding:"1px 6px", borderRadius:100, background:`${T.accent}15`, color:T.accent, fontWeight:700 }}>실시간</span>
                      </div>
                      <p style={{ color:T.textMuted, fontSize:11, marginBottom:10, lineHeight:1.5 }}>팀장이 프로젝트 설정 중이라면 공동 작업 코드를 입력하세요.</p>
                      <input value={rtCode} onChange={e => { setRtCode(e.target.value.toUpperCase()); setRtErr(""); }}
                        onKeyDown={e => e.key === "Enter" && handleRtJoin()}
                        placeholder="공동 작업 코드 입력"
                        style={{ width:"100%", padding:"9px 12px", background:T.surfaceHover, border:`1px solid ${rtErr ? T.danger : T.accent}44`, borderRadius:8, color:T.text, fontSize:13, outline:"none", fontFamily:"inherit", letterSpacing:3, fontWeight:700, boxSizing:"border-box", marginBottom:8 }} />
                      {rtErr && <p style={{ color:T.danger, fontSize:11, marginBottom:8 }}>❌ {rtErr}</p>}
                      <button onClick={handleRtJoin} disabled={!rtCode.trim() || rtJoining}
                        style={{ width:"100%", padding:"9px 0", background:rtCode.trim() ? `linear-gradient(135deg,${T.accent},${T.accentSub})` : T.border2, border:"none", borderRadius:8, color:rtCode.trim() ? "#fff" : T.textMuted, fontSize:13, fontWeight:700, cursor:rtCode.trim() ? "pointer" : "default", fontFamily:"inherit" }}>
                        {rtJoining ? "참가 중..." : "함께 설정"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
            <button onClick={onGlobalTimetable} style={{ display:"flex", alignItems:"center", gap:6, padding:"9px 14px", background:T.surfaceHover, border:`1px solid ${T.border}`, borderRadius:9, color:T.textSub, fontSize:13, cursor:"pointer", fontFamily:"inherit" }}>
              📅 시간표 등록
            </button>
            <button onClick={()=>setShowNewFolder(true)} style={{ display:"flex", alignItems:"center", gap:6, padding:"9px 14px", background:T.surfaceHover, border:`1px solid ${T.border}`, borderRadius:9, color:T.textSub, fontSize:13, cursor:"pointer", fontFamily:"inherit" }}>
              📁 새 폴더
            </button>
            <button aria-label="새 프로젝트 만들기" onClick={onNew} style={{ display:"flex", alignItems:"center", gap:7, padding:"9px 18px", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:9, color:"#fff", fontSize:13, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
              <SVG d={I.plus} size={13} /> 새 프로젝트
            </button>
          </div>
        </div>
        {/* 새 폴더 모달 */}
        {showNewFolder && (
          <div style={{ position:"fixed", inset:0, zIndex:2000, background:"rgba(0,0,0,.5)", display:"flex", alignItems:"center", justifyContent:"center" }}
            onClick={()=>setShowNewFolder(false)}>
            <div onClick={e=>e.stopPropagation()} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:14, padding:28, width:360 }}>
              <h3 style={{ color:T.text, fontSize:16, fontWeight:700, marginBottom:16 }}>📁 새 폴더 만들기</h3>
              <input value={newFolderName} onChange={e=>setNewFolderName(e.target.value)} onKeyDown={e=>e.key==="Enter"&&createFolder()}
                placeholder="폴더 이름 입력"
                style={{ width:"100%", padding:"10px 14px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8, color:T.text, fontSize:13, outline:"none", fontFamily:"inherit", marginBottom:16, boxSizing:"border-box" }} />
              <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
                <button onClick={()=>setShowNewFolder(false)} style={{ padding:"8px 16px", background:"none", border:`1px solid ${T.border2}`, borderRadius:8, color:T.textSub, cursor:"pointer", fontFamily:"inherit" }}>취소</button>
                <button onClick={createFolder} style={{ padding:"8px 18px", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:8, color:"#fff", fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>만들기</button>
              </div>
            </div>
          </div>
        )}

        {/* ── 폴더 열린 상태: 폴더 내부 뷰 ── */}
        {openFolder ? (
          <div>
            {/* 폴더 헤더 */}
            <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:20 }}>
              <button onClick={()=>setOpenFolderId(null)} style={{ background:"none", border:`1px solid ${T.border2}`, borderRadius:7, color:T.textSub, fontSize:12, cursor:"pointer", padding:"5px 10px", fontFamily:"inherit" }}>← 목록으로</button>
              <span style={{ fontSize:22 }}>📂</span>
              {editingFolder?.id === openFolder.id ? (
                <input value={editingFolder.name} autoFocus
                  onChange={e=>setEditingFolder({...editingFolder, name:e.target.value})}
                  onKeyDown={e=>{if(e.key==="Enter"){renameFolder(openFolder.id, editingFolder.name);setEditingFolder(null);}if(e.key==="Escape")setEditingFolder(null);}}
                  onBlur={()=>{renameFolder(openFolder.id, editingFolder.name);setEditingFolder(null);}}
                  style={{ fontSize:18, fontWeight:700, color:T.text, background:"transparent", border:`1px solid ${T.accent}`, borderRadius:6, padding:"2px 8px", outline:"none", fontFamily:"inherit", minWidth:120 }} />
              ) : (
                <h2 style={{ color:T.text, fontSize:18, fontWeight:800, flex:1 }}>{openFolder.name}</h2>
              )}
              <span style={{ color:T.textMuted, fontSize:12 }}>{openFolderProjects.length}개</span>
              <button onClick={()=>setEditingFolder({id:openFolder.id, name:openFolder.name})} style={{ padding:"5px 10px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:7, color:T.textSub, fontSize:11, cursor:"pointer", fontFamily:"inherit" }}>✏️ 이름 수정</button>
              <button onClick={()=>{if(window.confirm(`"${openFolder.name}" 폴더를 삭제할까요? 안의 프로젝트는 목록으로 돌아옵니다.`)){deleteFolder(openFolder.id);}}} style={{ padding:"5px 10px", background:"transparent", border:`1px solid ${T.danger}44`, borderRadius:7, color:T.danger, fontSize:11, cursor:"pointer", fontFamily:"inherit" }}>🗑 폴더 삭제</button>
            </div>
            {/* 폴더 내 프로젝트 목록 */}
            {openFolderProjects.length === 0 ? (
              <div style={{ textAlign:"center", padding:"60px 0", color:T.textMuted }}>
                <p style={{ fontSize:40 }}>📭</p>
                <p style={{ fontSize:14, fontWeight:700, color:T.text, marginBottom:6 }}>폴더가 비어 있습니다</p>
                <p style={{ fontSize:12 }}>프로젝트 카드의 ⋮ 메뉴에서 이 폴더로 이동하세요.</p>
              </div>
            ) : (
              <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(280px,1fr))", gap:16 }}>
                {openFolderProjects.map(p => (
                  <ProjCard key={p.id} T={T} project={p} currentAccount={currentAccount}
                    folders={folders}
                    onMoveToFolder={(fId, pId, oldFId) => dropToFolder(fId, pId, oldFId)}
                    onRemoveFromFolder={removeFromFolder}
                    draggable onDragStart={e=>{e.stopPropagation();e.dataTransfer.setData("projectId",p.id);}}
                    onClick={() => onOpen(p)} onDelete={() => onDelete(p.id)} />
                ))}
              </div>
            )}
          </div>
        ) : (<>
        {/* ── 폴더 목록 (닫힌 상태) ── */}
        {folders.length > 0 && (
          <div style={{ marginBottom:24 }}>
            <p style={{ color:T.textMuted, fontSize:11, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:.5 }}>📁 폴더</p>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(160px,1fr))", gap:10 }}>
              {folders.map(folder => {
                const cnt = projects.filter(p=>folder.projectIds.includes(p.id)).length;
                const isOver = dragOverFolder===folder.id;
                return (
                  <div key={folder.id}
                    onDragOver={e=>{e.preventDefault();setDragOverFolder(folder.id);}}
                    onDragLeave={()=>setDragOverFolder(null)}
                    onDrop={e=>{e.preventDefault();const pid=e.dataTransfer.getData("projectId");if(pid){const oldF=folders.find(f=>f.id!==folder.id&&f.projectIds.includes(pid));dropToFolder(folder.id,pid,oldF?.id);}setDragOverFolder(null);}}
                    onClick={()=>setOpenFolderId(folder.id)}
                    style={{ background:isOver?`${T.accent}12`:T.surface, border:`2px ${isOver?"solid":"dashed"} ${isOver?T.accent:T.border}`, borderRadius:12, padding:"18px 14px", cursor:"pointer", transition:"all .15s", textAlign:"center", position:"relative" }}
                    onMouseEnter={e=>{if(!isOver){e.currentTarget.style.borderColor=T.accent;e.currentTarget.style.background=`${T.accent}08`;}}}
                    onMouseLeave={e=>{if(!isOver){e.currentTarget.style.borderColor=T.border;e.currentTarget.style.background=T.surface;}}}>
                    {/* 우측 상단 버튼들 */}
                    <div onClick={e=>e.stopPropagation()} style={{ position:"absolute", top:6, right:6, display:"flex", gap:3 }}>
                      <button onClick={()=>setEditingFolder({id:folder.id, name:folder.name})} title="이름 수정"
                        style={{ background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:11, padding:"2px 4px", borderRadius:4 }}
                        onMouseEnter={e=>e.currentTarget.style.color=T.accent}
                        onMouseLeave={e=>e.currentTarget.style.color=T.textMuted}>✏️</button>
                      <button onClick={()=>{if(window.confirm(`"${folder.name}" 폴더를 삭제할까요? 프로젝트는 목록으로 돌아옵니다.`)){deleteFolder(folder.id);}}} title="폴더 삭제"
                        style={{ background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:11, padding:"2px 4px", borderRadius:4 }}
                        onMouseEnter={e=>e.currentTarget.style.color=T.danger}
                        onMouseLeave={e=>e.currentTarget.style.color=T.textMuted}>✕</button>
                    </div>
                    <div style={{ fontSize:36, marginBottom:8 }}>📁</div>
                    <p style={{ color:T.text, fontSize:13, fontWeight:700, marginBottom:4, wordBreak:"break-all" }}>{folder.name}</p>
                    <p style={{ color:T.textMuted, fontSize:11 }}>{cnt}개 프로젝트</p>
                    {isOver && <p style={{ color:T.accent, fontSize:10, marginTop:4, fontWeight:700 }}>여기에 놓기</p>}
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {/* 폴더 이름 편집 모달 (목록에서) */}
        {editingFolder && !openFolderId && (
          <div onClick={()=>setEditingFolder(null)} style={{ position:"fixed", inset:0, zIndex:2000, background:"rgba(0,0,0,.5)", display:"flex", alignItems:"center", justifyContent:"center" }}>
            <div onClick={e=>e.stopPropagation()} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:14, padding:28, width:340 }}>
              <h3 style={{ color:T.text, fontSize:15, fontWeight:700, marginBottom:14 }}>📁 폴더 이름 수정</h3>
              <input value={editingFolder.name} autoFocus onChange={e=>setEditingFolder({...editingFolder,name:e.target.value})}
                onKeyDown={e=>{if(e.key==="Enter"){renameFolder(editingFolder.id,editingFolder.name);setEditingFolder(null);}}}
                style={{ width:"100%", padding:"10px 14px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8, color:T.text, fontSize:13, outline:"none", fontFamily:"inherit", marginBottom:14, boxSizing:"border-box" }} />
              <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
                <button onClick={()=>setEditingFolder(null)} style={{ padding:"8px 16px", background:"none", border:`1px solid ${T.border2}`, borderRadius:8, color:T.textSub, cursor:"pointer", fontFamily:"inherit" }}>취소</button>
                <button onClick={()=>{renameFolder(editingFolder.id,editingFolder.name);setEditingFolder(null);}} style={{ padding:"8px 18px", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:8, color:"#fff", fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>저장</button>
              </div>
            </div>
          </div>
        )}

        {/* 임시저장된 초안 카드 목록 */}
        {(drafts || []).length > 0 && (
          <div style={{ marginBottom: 28 }}>
            <div style={{ display:"flex", alignItems:"center", gap: 8, marginBottom: 12 }}>
              <span style={{ fontSize: 16 }}>💾</span>
              <h3 style={{ color: T.text, fontSize: 14, fontWeight: 700 }}>임시저장된 프로젝트 설정</h3>
              <span style={{ fontSize: 11, color: T.textMuted, padding: "2px 7px", background: T.surfaceHover, borderRadius: 100, border: `1px solid ${T.border2}` }}>{drafts.length}개</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(260px,1fr))", gap: 10 }}>
              {(drafts || []).map(draft => (
                <div key={draft.id} style={{ background: T.surface, border: `2px dashed ${T.accent}55`, borderRadius: 14, padding: "16px 18px", display:"flex", flexDirection:"column", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                    <span style={{ fontSize: 22, flexShrink: 0 }}>📝</span>
                    <div style={{ flex:1, minWidth:0 }}>
                      <p style={{ color: T.text, fontSize: 13, fontWeight: 700, marginBottom: 3, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{draft.projectName || "이름 없음"}</p>
                      <p style={{ ...SS.t10, color:T.textMuted }}>마지막 저장: {draft.savedAt}</p>
                      {draft.data?.topic && <p style={{ color: T.textSub, fontSize: 11, marginTop: 3 }}>💡 {draft.data.topic}</p>}
                      {draft.data?.members?.length > 0 && (
                        <p style={{ color: T.textMuted, fontSize: 10, marginTop: 2 }}>👥 {draft.data.members.map(m => m.name).join(", ")}</p>
                      )}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 7 }}>
                    <button onClick={() => onResumeDraft(draft)} style={{ flex: 1, padding: "7px 0", background: `linear-gradient(135deg,${T.accent},${T.accentSub})`, border: "none", borderRadius: 8, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>▶ 이어서 작성</button>
                    <button onClick={() => onDeleteDraft(draft.id)} style={{ padding: "7px 12px", background: "transparent", border: `1px solid ${T.border2}`, borderRadius: 8, color: T.textMuted, fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}
                      onMouseEnter={e => { e.currentTarget.style.borderColor = T.danger; e.currentTarget.style.color = T.danger; }}
                      onMouseLeave={e => { e.currentTarget.style.borderColor = T.border2; e.currentTarget.style.color = T.textMuted; }}>🗑</button>
                  </div>
                </div>
              ))}
              {/* 새 프로젝트 추가 카드 */}
              <div onClick={onNew} style={{ background: "transparent", border: `2px dashed ${T.border2}`, borderRadius: 14, padding: "16px 18px", display:"flex", flexDirection:"column", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer", minHeight: 110, transition: "all .15s" }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = T.accent; e.currentTarget.style.background = `${T.accent}06`; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = T.border2; e.currentTarget.style.background = "transparent"; }}>
                <span style={{ fontSize: 24, opacity: 0.5 }}>＋</span>
                <p style={{ ...SS.t12, color:T.textMuted }}>새 프로젝트 추가</p>
              </div>
            </div>
          </div>
        )}

        {projects.length === 0 && folders.length === 0 ? (
          <div style={{ textAlign: "center", padding: "80px 40px", background: T.surface, borderRadius: 20, border: `2px dashed ${T.border2}` }}>
            <img src={LOGO_URL} alt="Workend" style={{ width:64, height:64, objectFit:"contain", marginBottom:12, display:"block", margin:"0 auto 12px" }} />
            <h2 style={{ color: T.text, fontSize: 18, fontWeight: 700, marginBottom: 8 }}>첫 프로젝트를 시작해볼까요?</h2>
            <p style={{ color: T.textSub, fontSize: 13, marginBottom: 24 }}>새 프로젝트를 만들거나 초대 코드로 팀에 합류하세요.</p>
            <button onClick={onNew} style={{ padding: "11px 28px", background: `linear-gradient(135deg,${T.accent},${T.accentSub})`, border: "none", borderRadius: 10, color: "#fff", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>지금 시작하기</button>
          </div>
        ) : visibleProjects.length > 0 ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))", gap: 16 }}>
            {visibleProjects.map(p => <ProjCard key={p.id} T={T} project={p} currentAccount={currentAccount} folders={folders} onMoveToFolder={(fId, pId, oldFId) => dropToFolder(fId, pId, oldFId)} onRemoveFromFolder={removeFromFolder} draggable onDragStart={e=>{e.stopPropagation();e.dataTransfer.setData("projectId",p.id);}} onClick={() => onOpen(p)} onDelete={() => onDelete(p.id)} />)}
          </div>
        ) : (
          <div style={{ textAlign:"center", padding:"40px 0", color:T.textMuted }}>
            <p style={{ fontSize:13 }}>모든 프로젝트가 폴더에 정리되어 있습니다. 📁</p>
          </div>
        )}
        </>)}
        </>) : mainTab === "mailbox" ? (
          /* ── 알림 & 쪽지 전체 화면 ── */
          <MailboxFullScreen T={T} loginName={loginName} currentAccount={currentAccount} notifications={notifications} onClearNotif={onClearNotif}
            onOpenCompose={() => setTriggerCompose(n => n+1)} />
        ) : (
          /* ── 내 전체 작업 뷰 ── */
          <AllTasksView T={T} allMyTasks={allMyTasks} myByStatus={myByStatus} todayStr={todayStr} overdue={overdue} />
        )}
      </div>
    </div>
  );
}

// ─── 알림 & 쪽지 전체 화면 (메뉴에서 접근) ──────────────────────
function MailboxFullScreen({ T, loginName, currentAccount, notifications, onClearNotif, onOpenCompose }) {
  const [mailTab, setMailTab] = useState("inbox");
  const [dbMessages, setDbMessages] = useState([]);
  const [selectedMail, setSelectedMail] = useState(null);

  useEffect(() => {
    if (!currentAccount?.id) return;
    supabase.from("messages").select("*")
      .or(`receiver_id.eq.${currentAccount.id},sender_id.eq.${currentAccount.id}`)
      .order("created_at", { ascending: false })
      .then(({ data }) => setDbMessages(data || []));
  }, [currentAccount?.id]);

  const inbox  = dbMessages.filter(m => m.receiver_id === currentAccount?.id);
  const outbox = dbMessages.filter(m => m.sender_id  === currentAccount?.id);
  const unread = inbox.filter(m => !m.read).length;

  const TabBtn = ({ id, label, count }) => (
    <button onClick={()=>setMailTab(id)} style={{ flex:1, padding:"10px 0", border:"none", background:mailTab===id?T.surface:"transparent", color:mailTab===id?T.accent:T.textSub, fontSize:13, fontWeight:mailTab===id?700:400, cursor:"pointer", fontFamily:"inherit", borderBottom:mailTab===id?`2px solid ${T.accent}`:"2px solid transparent" }}>
      {label} {count>0?`(${count})`:""}
    </button>
  );

  return (
    <div>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:24 }}>
        <div>
          <h1 style={{ color:T.text, fontSize:24, fontWeight:800, marginBottom:4 }}>📬 알림 & 쪽지</h1>
          <p style={{ color:T.textSub, fontSize:13 }}>팀원에게 쪽지를 보내거나 알림을 확인하세요.</p>
        </div>
        <button onClick={onOpenCompose || (()=>{})}
          style={{ padding:"10px 20px", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:10, color:"#fff", fontSize:13, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
          ✎ 쪽지 작성
        </button>
      </div>
      <div style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:16, overflow:"hidden" }}>
        {/* 탭 */}
        <div style={{ display:"flex", borderBottom:`1px solid ${T.border}`, background:T.surfaceHover }}>
          <TabBtn id="notif"  label="🔔 알림"     count={notifications?.filter(n=>!n.read)?.length||0} />
          <TabBtn id="inbox"  label="📥 받은 쪽지" count={unread} />
          <TabBtn id="outbox" label="📤 보낸 쪽지" count={0} />
        </div>
        <div style={{ padding:24, minHeight:400 }}>
          {/* 알림 탭 */}
          {mailTab==="notif" && (
            <div>
              {(notifications||[]).length === 0 ? (
                <div style={{ textAlign:"center", padding:"60px 0", color:T.textMuted }}>
                  <p style={{ fontSize:36, marginBottom:12 }}>🔔</p>
                  <p style={{ fontSize:14, fontWeight:700, color:T.text }}>알림이 없습니다</p>
                </div>
              ) : (
                <>
                  <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:12 }}>
                    <button onClick={onClearNotif} style={{ fontSize:12, color:T.textMuted, background:"none", border:"none", cursor:"pointer", fontFamily:"inherit" }}>모두 지우기</button>
                  </div>
                  {(notifications||[]).map((n,i)=>(
                    <div key={i} style={{ display:"flex", gap:12, padding:"14px 16px", background:i%2===0?"transparent":`${T.border}11`, borderRadius:10, marginBottom:6 }}>
                      <span style={{ fontSize:20, flexShrink:0 }}>{n.icon||"🔔"}</span>
                      <div style={{ flex:1 }}>
                        <p style={{ color:T.text, fontSize:13, fontWeight:600, marginBottom:2 }}>{n.text}</p>
                        <p style={{ color:T.textMuted, fontSize:11 }}>{n.createdAt||""}</p>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
          {/* 받은 쪽지 */}
          {mailTab==="inbox" && (
            <div>
              {inbox.length===0 ? (
                <div style={{ textAlign:"center", padding:"60px 0", color:T.textMuted }}>
                  <p style={{ fontSize:36, marginBottom:12 }}>📭</p>
                  <p style={{ fontSize:14, fontWeight:700, color:T.text }}>받은 쪽지가 없습니다</p>
                </div>
              ) : inbox.map(m=>(
                <div key={m.id} onClick={()=>setSelectedMail(m)}
                  style={{ display:"flex", gap:12, padding:"14px 16px", borderRadius:10, marginBottom:6, cursor:"pointer", background:!m.read?`${T.accent}08`:"transparent", border:`1px solid ${!m.read?T.accent+"33":T.border}` }}
                  onMouseEnter={e=>e.currentTarget.style.background=`${T.accent}10`}
                  onMouseLeave={e=>e.currentTarget.style.background=!m.read?`${T.accent}08`:"transparent"}>
                  <div style={{ width:36,height:36,borderRadius:"50%",background:T.accent,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontSize:14,fontWeight:700,flexShrink:0 }}>{(m.sender_name||"?")[0]}</div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                      <span style={{ color:T.text, fontSize:13, fontWeight:!m.read?700:400 }}>{m.sender_name||"알 수 없음"}</span>
                      <span style={{ color:T.textMuted, fontSize:10 }}>{m.created_at?.slice(0,10)}</span>
                    </div>
                    <p style={{ color:T.textSub, fontSize:12, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", marginTop:2 }}>{m.content}</p>
                  </div>
                  {!m.read && <div style={{ width:8,height:8,borderRadius:"50%",background:T.accent,flexShrink:0,alignSelf:"center" }} />}
                </div>
              ))}
            </div>
          )}
          {/* 보낸 쪽지 */}
          {mailTab==="outbox" && (
            <div>
              {outbox.length===0 ? (
                <div style={{ textAlign:"center", padding:"60px 0", color:T.textMuted }}>
                  <p style={{ fontSize:36, marginBottom:12 }}>📤</p>
                  <p style={{ fontSize:14, fontWeight:700, color:T.text }}>보낸 쪽지가 없습니다</p>
                </div>
              ) : outbox.map(m=>(
                <div key={m.id} style={{ display:"flex", gap:12, padding:"14px 16px", borderRadius:10, marginBottom:6, border:`1px solid ${T.border}` }}>
                  <div style={{ width:36,height:36,borderRadius:"50%",background:`${T.accent}40`,display:"flex",alignItems:"center",justifyContent:"center",color:T.accent,fontSize:14,fontWeight:700,flexShrink:0 }}>→</div>
                  <div style={{ flex:1 }}>
                    <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                      <span style={{ color:T.text, fontSize:13, fontWeight:600 }}>받는 사람: {m.receiver_name||"알 수 없음"}</span>
                      <span style={{ color:T.textMuted, fontSize:10 }}>{m.created_at?.slice(0,10)}</span>
                    </div>
                    <p style={{ color:T.textSub, fontSize:12, marginTop:2 }}>{m.content}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      {/* 쪽지 상세 모달 */}
      {selectedMail && (
        <div onClick={()=>setSelectedMail(null)} style={{ position:"fixed", inset:0, zIndex:2000, background:"rgba(0,0,0,.5)", display:"flex", alignItems:"center", justifyContent:"center" }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:16, padding:28, width:560, maxHeight:"80vh", overflowY:"auto", boxShadow:"0 24px 60px rgba(0,0,0,.3)" }}>
            <div style={{ display:"flex", justifyContent:"space-between", marginBottom:16 }}>
              <h3 style={{ color:T.text, fontSize:16, fontWeight:800 }}>📧 쪽지</h3>
              <button onClick={()=>setSelectedMail(null)} style={{ background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:18 }}>×</button>
            </div>
            <div style={{ padding:"12px 14px", background:T.surfaceHover, borderRadius:8, marginBottom:14 }}>
              <p style={{ color:T.textMuted, fontSize:11, marginBottom:2 }}>보낸 사람</p>
              <p style={{ color:T.text, fontSize:13, fontWeight:700 }}>{selectedMail.sender_name}</p>
              <p style={{ color:T.textMuted, fontSize:11, marginTop:8, marginBottom:2 }}>받은 날짜</p>
              <p style={{ color:T.textSub, fontSize:12 }}>{selectedMail.created_at?.slice(0,16)}</p>
            </div>
            <p style={{ color:T.text, fontSize:14, lineHeight:1.7 }}>{selectedMail.content}</p>
          </div>
        </div>
      )}
      {showTutorial && <TutorialModal T={T} onClose={()=>setShowTutorial(false)} />}
    </div>
  );
}

function AllTasksView({ T, allMyTasks, myByStatus, todayStr, overdue }) {
  const [collapsed, setCollapsed] = useState({ todo: false, done: true }); // 기본: 완료는 접힘
  const [viewMode, setViewMode] = useState("kanban"); // kanban | gantt
  const today = new Date();

  const toggle = (status) => setCollapsed(c => ({ ...c, [status]: !c[status] }));

  // 전체 프로젝트 간트용 날짜 범위
  const allDates = allMyTasks.flatMap(t => [t.startDate, t.deadline].filter(Boolean).map(d => new Date(d)));
  const ganttMinDate = allDates.length ? new Date(Math.min(...allDates) - 3*86400000) : new Date(today.getFullYear(), today.getMonth(), 1);
  const ganttMaxDate = allDates.length ? new Date(Math.max(...allDates) + 7*86400000) : new Date(today.getFullYear(), today.getMonth()+2, 0);
  const ganttTotal = Math.max(Math.ceil((ganttMaxDate - ganttMinDate)/86400000), 14);
  const [gStart, setGStart] = useState(0);
  const [gDays,  setGDays]  = useState(Math.min(ganttTotal, 30));
  const gRef = useRef(null);
  const [gW, setGW] = useState(600);
  useEffect(() => {
    if (!gRef.current) return;
    const ro = new ResizeObserver(e => setGW(e[0].contentRect.width - 180));
    ro.observe(gRef.current);
    return () => ro.disconnect();
  }, []);
  const gViewStart = new Date(ganttMinDate); gViewStart.setDate(gViewStart.getDate() + gStart);
  const gDaysArr = Array.from({ length: gDays }, (_, i) => { const d = new Date(gViewStart); d.setDate(d.getDate()+i); return d; });
  const gDayW = Math.max(Math.floor(gW / gDays), 12);
  const todayStr2 = today.toISOString().slice(0,10);
  const goTodayG = () => {
    const off = Math.ceil((today - ganttMinDate)/86400000);
    setGStart(Math.max(0, Math.min(ganttTotal - gDays, off - Math.floor(gDays/2))));
  };
  const handleWheelG = (e) => {
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? Math.floor(gDays*0.15) : -Math.floor(gDays*0.15);
    setGStart(s => Math.max(0, Math.min(ganttTotal - gDays, s + delta)));
  };

  // non-passive wheel
  useEffect(() => {
    const el = gRef.current;
    if (!el) return;
    el.addEventListener("wheel", handleWheelG, { passive: false });
    return () => el.removeEventListener("wheel", handleWheelG);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gDays, ganttTotal]);
  const getGBar = (t) => {
    const s = new Date((t.startDate||todayStr2).slice(0,10));
    const e = new Date((t.deadline || (() => { const d2 = new Date(s); d2.setDate(d2.getDate()+5); return d2.toISOString().slice(0,10); })()).slice(0,10));
    const sOff = Math.ceil((s - gViewStart)/86400000);
    const eOff = Math.ceil((e - gViewStart)/86400000);
    if (eOff < 0 || sOff > gDays) return null;
    return { left: Math.max(0, sOff)*gDayW, width: Math.max((Math.min(gDays, eOff) - Math.max(0, sOff))*gDayW, gDayW*0.8) };
  };
  const PASTEL = ["#a5b4fc","#93c5fd","#6ee7b7","#fcd34d","#f9a8d4","#fca5a5","#c4b5fd","#fdba74","#86efac","#67e8f9"];

  return (
    <div>
      <div style={{ display:"flex", alignItems:"center", justifyContent: "space-between", marginBottom: 24 }}>
        <div>
          <h1 style={{ color: T.text, fontSize: 26, fontWeight: 800, marginBottom: 4 }}>내 전체 작업</h1>
          <p style={{ color:T.textSub, fontSize:13 }}>모든 프로젝트의 내 작업을 한 눈에</p>
        </div>
        <div style={{ display: "flex", background: T.surfaceHover, borderRadius: 9, padding: 3, border: `1px solid ${T.border}` }}>
          {[["kanban","📋 목록"],["gantt","📅 간트"]].map(([v, label]) => (
            <button key={v} onClick={() => setViewMode(v)}
              style={{ padding: "6px 14px", border: "none", borderRadius: 7, cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: 700, background: viewMode === v ? T.surface : "transparent", color: viewMode === v ? T.text : T.textMuted, transition: "all .15s" }}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {/* 요약 */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12, marginBottom: 24 }}>
        {[
          ["전체", allMyTasks.length, T.accent, "📋"],
          ["진행중", myByStatus.doing.length, SC.doing, "⚡"],
          ["미진행", myByStatus.todo.length, SC.todo, "⏳"],
          ["기한초과", overdue.length, T.danger, "⚠️"],
        ].map(([l, v, c, ic]) => (
          <div key={l} style={{ padding: "16px 18px", background: T.card, border: `1px solid ${l==="기한초과"&&v>0 ? T.danger+"55" : T.border}`, borderRadius: 13 }}>
            <div style={{ fontSize: 18, marginBottom: 5 }}>{ic}</div>
            <div style={{ color: c, fontSize: 22, fontWeight: 800, marginBottom: 2 }}>{v}</div>
            <div style={{ color:T.textSub, fontSize:11 }}>{l}</div>
          </div>
        ))}
      </div>
      {allMyTasks.length === 0 ? (
        <div style={{ textAlign: "center", padding: "60px", background: T.surface, borderRadius: 16, border: `1px solid ${T.border}` }}>
          <div style={{ fontSize: 40, marginBottom: 10 }}>🎯</div>
          <p style={{ color: T.textSub, fontSize: 14 }}>할당된 작업이 없습니다.</p>
        </div>
      ) : viewMode === "kanban" ? (
        <div style={{ display:"flex", flexDirection:"column", gap: 12 }}>
          {["doing","todo","done"].map(status => {
            const tasks = myByStatus[status];
            if (tasks.length === 0) return null;
            const isCol = collapsed[status];
            return (
              <div key={status} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 13, overflow: "hidden" }}>
                <div onClick={() => toggle(status)} style={{ padding: "12px 18px", background: T.surface, borderBottom: isCol ? "none" : `1px solid ${T.border}`, display:"flex", alignItems:"center", gap: 8, cursor: "pointer", userSelect: "none" }}
                  onMouseEnter={e => e.currentTarget.style.background = T.surfaceHover}
                  onMouseLeave={e => e.currentTarget.style.background = T.surface}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: SC[status] }} />
                  <span style={{ color:T.text, fontSize:13, ...SS.w700 }}>{ST[status]}</span>
                  <span style={{ ...SS.t11, color:T.textMuted }}>({tasks.length})</span>
                  <span style={{ marginLeft: "auto", color: T.textMuted, fontSize: 12 }}>{isCol ? "▶" : "▼"}</span>
                </div>
                {!isCol && (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(260px,1fr))", gap: 10, padding: 14 }}>
                    {tasks.map(t => {
                      const isOverdue = t.deadline && t.deadline < todayStr && t.status !== "done";
                      return (
                        <div key={t.id} style={{ padding: "12px 14px", background: T.surface, border: `1px solid ${isOverdue ? T.danger+"44" : T.border}`, borderRadius: 10 }}>
                          <div style={{ display:"flex", alignItems:"center", gap: 5, marginBottom: 5 }}>
                            <span style={{ fontSize: 12 }}>{t.procIcon}</span>
                            <span style={{ ...SS.t10, color:T.textMuted }}>{t.projectName} · {t.procName}</span>
                          </div>
                          <p style={{ color: T.text, fontSize: 12, fontWeight: 600, marginBottom: 6, lineHeight: 1.4, textDecoration: t.status==="done" ? "line-through" : "none" }}>{t.title}</p>
                          {t.deadline && <span style={{ fontSize: 10, padding: "2px 6px", borderRadius: 100, background: isOverdue?`${T.danger}15`:`${T.warn}10`, color: isOverdue?T.danger:T.warn, fontWeight: 600 }}>📅 {t.deadline}{isOverdue ? " ⚠" : ""}</span>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* 전체 프로젝트 통합 간트차트 */
        <div>
          <div style={{ display: "flex", gap: 7, marginBottom: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ ...SS.t11, color:T.textMuted }}>줌:</span>
            {[["−",()=>setGDays(d=>Math.min(ganttTotal,Math.ceil(d*1.5)))],["+",()=>setGDays(d=>Math.max(7,Math.floor(d*0.6)))],["전체",()=>{setGStart(0);setGDays(Math.min(ganttTotal,30));}],["◀",()=>setGStart(s=>Math.max(0,s-Math.floor(gDays*0.3)))],["▶",()=>setGStart(s=>Math.min(ganttTotal-gDays,s+Math.floor(gDays*0.3)))]].map(([l,fn])=>(
              <button key={l} onClick={fn} style={{ padding:"4px 9px",background:T.surfaceHover,border:`1px solid ${T.border2}`,borderRadius:6,color:T.textSub,fontSize:11,cursor:"pointer",fontFamily:"inherit" }}>{l}</button>
            ))}
            <button onClick={goTodayG} style={{ padding:"4px 10px",background:`${T.accent}15`,border:`1px solid ${T.accent}44`,borderRadius:6,color:T.accent,fontSize:11,fontWeight:700,cursor:"pointer",fontFamily:"inherit" }}>📍 오늘</button>
          </div>
          {/* 프로젝트 색상 범례 */}
          {(() => {
            const projIds = [...new Set(allMyTasks.map(t => t.projectId))];
            return projIds.length > 0 ? (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
                {projIds.map((pid, idx) => {
                  const name = allMyTasks.find(t => t.projectId === pid)?.projectName || pid;
                  return (
                    <div key={pid} style={{ display:"flex", alignItems:"center", gap: 4 }}>
                      <div style={{ width: 10, height: 10, borderRadius: 3, background: PASTEL[idx % PASTEL.length] }} />
                      <span style={{ color: T.textSub, fontSize: 10 }}>{name}</span>
                    </div>
                  );
                })}
              </div>
            ) : null;
          })()}
          <div ref={gRef} style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:13,overflow:"auto" }}>
            <div style={{ display:"flex",borderBottom:`1px solid ${T.border}`,position:"sticky",top:0,background:T.card,zIndex:3 }}>
              <div style={{ width:180,flexShrink:0,padding:"8px 14px",borderRight:`1px solid ${T.border}`,color:T.textMuted,fontSize:11,fontWeight:600 }}>작업 / 프로젝트</div>
              <div style={{ display:"flex",minWidth:gDaysArr.length*gDayW }}>
                {gDaysArr.map((d,i)=>(
                  <div key={i} style={{ width:gDayW,flexShrink:0,textAlign:"center",background:d.toDateString()===today.toDateString()?`${T.accent}20`:(d.getDay()===0||d.getDay()===6)?`${T.border}33`:"transparent",padding:"3px 0" }}>
                    {(i===0||d.getDate()===1)&&<div style={{color:T.textMuted,fontSize:7,fontWeight:700}}>{d.getMonth()+1}월</div>}
                    {gDayW>=14&&<div style={{color:d.toDateString()===today.toDateString()?T.accent:T.textMuted,fontSize:7,fontWeight:d.toDateString()===today.toDateString()?800:400}}>{d.getDate()}</div>}
                  </div>
                ))}
              </div>
            </div>
            {allMyTasks.map((t,ti)=>{
              const bar=getGBar(t);
              // 프로젝트별 고정 색상 (같은 프로젝트 = 같은 색)
              const projIdx = [...new Set(allMyTasks.map(x=>x.projectId))].indexOf(t.projectId);
              const color = PASTEL[projIdx % PASTEL.length];
              const isOver=t.deadline&&t.deadline<todayStr2&&t.status!=="done";
              return (
                <div key={t.id} style={{display:"flex",borderBottom:`1px solid ${T.border}`,minHeight:44}}>
                  <div style={{width:180,flexShrink:0,padding:"7px 10px",borderRight:`1px solid ${T.border}`,display:"flex",flexDirection:"column",justifyContent:"center",gap:2,borderLeft:`3px solid ${color}`}}>
                    <p style={{color:T.text,fontSize:10,fontWeight:600,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",textDecoration:t.status==="done"?"line-through":"none"}}>{t.title}</p>
                    <span style={{color:color,fontSize:9,fontWeight:700}}>{t.projectName}</span>
                  </div>
                  <div style={{position:"relative",flex:1,display:"flex",alignItems:"center",minWidth:gDaysArr.length*gDayW,overflow:"hidden"}}>
                    {(()=>{const off=Math.ceil((today-gViewStart)/86400000);return off>=0&&off<=gDays?<div style={{position:"absolute",left:off*gDayW,top:0,bottom:0,width:1.5,background:T.accent,opacity:.6,zIndex:2}}/>:null;})()}
                    {bar&&<div style={{position:"absolute",left:bar.left+1,width:bar.width-2,height:20,borderRadius:5,background:t.status==="done"?`${T.success}88`:isOver?`${T.danger}88`:`${color}cc`,border:`1px solid ${color}`,display:"flex",alignItems:"center",paddingLeft:5,overflow:"hidden",boxShadow:`0 2px 6px ${color}55`}}>
                      <span style={{color:"#fff",fontSize:8,fontWeight:700,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",textShadow:"0 1px 2px rgba(0,0,0,.35)"}}>{t.title}</span>
                    </div>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 쪽지 작성 컴포넌트 (Gmail 스타일) ──────────────────────────────
function MsgComposer({ T, loginName, onSend }) {
  const [open, setOpen]     = useState(false);
  const [to, setTo]         = useState("");
  const [team, setTeam]     = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody]     = useState("");
  const send = () => {
    if (!body.trim()) return;
    onSend({ to: to.trim() || "전체", team: team.trim(), subject: subject.trim() || "(제목 없음)", body: body.trim() });
    setTo(""); setTeam(""); setSubject(""); setBody(""); setOpen(false);
  };
  if (!open) return (
    <button onClick={() => setOpen(true)} style={{ width: "100%", padding: "7px 0", background: `linear-gradient(135deg,#7c6af7,#a855f7)`, border: "none", borderRadius: 8, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", display:"flex", alignItems:"center", justifyContent: "center", gap: 6 }}>
      ✏️ 새 쪽지 작성
    </button>
  );
  return (
    <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 10, overflow: "hidden" }}>
      <div style={{ padding: "8px 12px", background: `linear-gradient(135deg,#7c6af7,#a855f7)`, display:"flex", alignItems:"center", justifyContent: "space-between" }}>
        <span style={{ color: "#fff", fontSize: 12, fontWeight: 700 }}>새 쪽지</span>
        <button onClick={() => setOpen(false)} style={{ background: "none", border: "none", color: "#fff", cursor: "pointer", fontSize: 14, opacity: 0.8 }}>×</button>
      </div>
      <div style={{ padding: "10px 12px", display:"flex", flexDirection:"column", gap: 6 }}>
        <div style={{ display: "flex", borderBottom: `1px solid ${T.border}`, paddingBottom: 5, alignItems: "center", gap: 6 }}>
          <span style={{ color: "#7c6af7", fontSize: 10, fontWeight: 700, minWidth: 28 }}>발신</span>
          <span style={{ color:T.textSub, fontSize:11 }}>{loginName}</span>
        </div>
        <div style={{ display: "flex", borderBottom: `1px solid ${T.border}`, paddingBottom: 5, alignItems: "center", gap: 6 }}>
          <span style={{ color: T.textMuted, fontSize: 10, fontWeight: 700, minWidth: 28 }}>소속</span>
          <input value={team} onChange={e => setTeam(e.target.value)} placeholder="팀/소속 (예: 개발팀)"
            style={{ flex:1, background:"none", border:"none", color:T.text, fontSize:11, outline:"none", fontFamily:"inherit" }} />
        </div>
        <div style={{ display: "flex", borderBottom: `1px solid ${T.border}`, paddingBottom: 5, alignItems: "center", gap: 6 }}>
          <span style={{ color: T.textMuted, fontSize: 10, fontWeight: 700, minWidth: 28 }}>받는</span>
          <input value={to} onChange={e => setTo(e.target.value)} placeholder="팀원 이름 (미입력 시 전체)"
            style={{ flex:1, background:"none", border:"none", color:T.text, fontSize:11, outline:"none", fontFamily:"inherit" }} />
        </div>
        <div style={{ display: "flex", borderBottom: `1px solid ${T.border}`, paddingBottom: 5, alignItems: "center", gap: 6 }}>
          <span style={{ color: T.textMuted, fontSize: 10, fontWeight: 700, minWidth: 28 }}>제목</span>
          <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="제목 입력"
            style={{ flex:1, background:"none", border:"none", color:T.text, fontSize:11, outline:"none", fontFamily:"inherit" }} />
        </div>
        <textarea value={body} onChange={e => setBody(e.target.value)} placeholder="내용을 입력하세요..."
          rows={4} style={{ width: "100%", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 6, color: T.text, fontSize: 11, padding: "8px 10px", outline: "none", resize: "none", fontFamily: "inherit", boxSizing: "border-box" }} />
        <button onClick={send} style={{ alignSelf: "flex-end", padding: "6px 18px", background: `linear-gradient(135deg,#7c6af7,#a855f7)`, border: "none", borderRadius: 7, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", display:"flex", alignItems:"center", gap: 5 }}>
          📤 전송
        </button>
      </div>
    </div>
  );
}

// ─── 쪽지 작성 본문 컴포넌트 (드래그창 + 패널 공용) ────────────────────────
function ComposeBody({ T, loginName, currentAccount, projectMembers = [], onSend }) {
  const [to, setTo] = useState("");
  const [toAccountId, setToAccountId] = useState(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [suggestions, setSuggestions] = useState([]);

  // 가입된 팀원만 (accountId가 있는 멤버)
  const members = projectMembers.filter(m => m.name !== loginName && m.accountId);

  const handleToChange = (val) => {
    setTo(val);
    setToAccountId(null);
    if (val.length >= 1) {
      setSuggestions(members.filter(m => m.name.includes(val)));
    } else {
      setSuggestions([]);
    }
  };

  const send = () => {
    if (!to.trim()) { alert("받는 사람을 입력하세요."); return; }
    if (!toAccountId) { alert("유효한 팀원을 선택해주세요."); return; }
    if (!subject.trim()) { alert("제목을 입력하세요."); return; }
    onSend({ to, toAccountId, subject, body });
    setTo(""); setToAccountId(null); setSubject(""); setBody(""); setSuggestions([]);
  };

  return (
    <div style={{ padding: "12px 14px", display:"flex", flexDirection:"column", gap: 8 }}>
      {/* 받는 사람 */}
      <div style={{ position: "relative" }}>
        <div style={{ display: "flex", borderBottom: `1px solid ${T.border}`, paddingBottom: 5, alignItems: "center", gap: 6 }}>
          <span style={{ color: T.textMuted, fontSize: 10, fontWeight: 700, minWidth: 32 }}>받는</span>
          <input value={to} onChange={e => handleToChange(e.target.value)} placeholder="팀원 이름 입력"
            style={{ flex:1, background:"none", border:"none", color:T.text, fontSize:11, outline:"none", fontFamily:"inherit" }} />
          {toAccountId && <span style={{ fontSize: 10, color: T.success }}>✓</span>}
        </div>
        {suggestions.length > 0 && (
          <div style={{ position: "absolute", top: "100%", left: 0, right: 0, background: T.surface, border: `1px solid ${T.border}`, borderRadius: 7, zIndex: 100, overflow: "hidden", boxShadow: "0 4px 16px rgba(0,0,0,.2)" }}>
            {suggestions.map(m => (
              <div key={m.id} onClick={() => { setTo(m.name); setToAccountId(m.accountId); setSuggestions([]); }}
                style={{ padding: "7px 12px", cursor: "pointer", fontSize: 11, color: T.text }}
                onMouseEnter={e => e.currentTarget.style.background = T.surfaceHover}
                onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                <span style={{ fontWeight: 600 }}>{m.name}</span>
                {m.role && <span style={{ color: T.textMuted, fontSize: 10, marginLeft: 6 }}>{m.role}</span>}
              </div>
            ))}
          </div>
        )}
      </div>
      <div style={{ display: "flex", borderBottom: `1px solid ${T.border}`, paddingBottom: 5, alignItems: "center", gap: 6 }}>
        <span style={{ color: T.textMuted, fontSize: 10, fontWeight: 700, minWidth: 32 }}>제목</span>
        <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="제목 입력"
          style={{ flex:1, background:"none", border:"none", color:T.text, fontSize:11, outline:"none", fontFamily:"inherit" }} />
      </div>
      <textarea value={body} onChange={e => setBody(e.target.value)} placeholder="내용을 입력하세요..."
        rows={10} style={{ width: "100%", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 6, color: T.text, fontSize: 12, padding: "10px 12px", outline: "none", resize: "vertical", fontFamily: "inherit", boxSizing: "border-box", minHeight: 200 }} />
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button onClick={send} style={{ padding: "7px 20px", background: `linear-gradient(135deg,#7c6af7,#a855f7)`, border: "none", borderRadius: 7, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
          📤 전송
        </button>
      </div>
    </div>
  );
}

function Sidebar({ T, dark, setDark, loginName, currentAccount, activeItem, items, extra, onItemClick, projectInfo, onLogout, onGoHome, notifications, onClearNotif, onAddNotif, collapsed, onCollapse, projectMembers = [], onOpenProfile, lang, setLang, triggerCompose }) {
  const [showProfile, setShowProfile] = useState(false);
  const [showNotif, setShowNotif] = useState(false);
  const isProfessor = currentAccount?.account_type === "professor";
  const [profileName,      setProfileName]      = useState(loginName || "");
  const [profileStudentId, setProfileStudentId] = useState(currentAccount?.student_id || "");
  const [profileEmail,     setProfileEmail]     = useState(currentAccount?.email || "");
  const [profileSchool,    setProfileSchool]    = useState(currentAccount?.school || "");
  const [profileDept,      setProfileDept]      = useState(currentAccount?.department || "");
  const [profileSaving,    setProfileSaving]    = useState(false);
  const [mailTab, setMailTab] = useState("inbox");
  const [dbMessages, setDbMessages] = useState([]);
  const [selectedMail, setSelectedMail] = useState(null);
  const [showCompose, setShowCompose] = useState(false);
  const [composePos, setComposePos] = useState({ x: null, y: null });
  const [isDraggingCompose, setIsDraggingCompose] = useState(false);
  const dragOffset = useRef({ x: 0, y: 0 });
  const composeRef = useRef(null);
  // MailboxFullScreen에서 쪽지 작성 트리거
  useEffect(() => { if (triggerCompose) { setShowCompose(true); setComposePos({ x: null, y: null }); } }, [triggerCompose]);
  // 체크박스 선택 삭제
  const [checkedMails, setCheckedMails] = useState(new Set());
  const toggleCheck = (id) => setCheckedMails(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
  const checkAll = (ids) => setCheckedMails(new Set(ids));
  const clearCheck = () => setCheckedMails(new Set());
  const deleteChecked = async (ids) => {
    for (const id of ids) { try { await sbDeleteMessage(id); } catch {} }
    setDbMessages(prev => prev.filter(m => !ids.has(m.id)));
    clearCheck();
  };
  const deleteCheckedNotifs = (indices) => {
    const arr = (notifications||[]).filter((_,i)=>!indices.has(i));
    if (onClearNotif) onClearNotif(arr);
    clearCheck();
  };
  const unread = (notifications || []).filter(n => !n.read).length;
  const unreadMail = dbMessages.filter(m => m.to_account_id === currentAccount?.id && !m.read).length;
  const isCollapsed = collapsed ?? false;
  const w = isCollapsed ? 60 : 220;

  // DB 쪽지 로드
  useEffect(() => {
    if (!currentAccount?.id) return;
    sbGetMessages(currentAccount.id).then(setDbMessages).catch(() => {});
    // Realtime 구독
    const ch = supabase.channel(`messages-${currentAccount.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages",
        filter: `to_account_id=eq.${currentAccount.id}` },
        payload => {
          setDbMessages(prev => [payload.new, ...prev]);
          if (onAddNotif) onAddNotif(`📩 ${payload.new.from_name}: ${payload.new.subject}`, "📩");
        })
      .subscribe();
    return () => supabase.removeChannel(ch);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentAccount?.id]);

  const sentMails = dbMessages.filter(m => m.from_account_id === currentAccount?.id);
  const receivedMails = dbMessages.filter(m => m.to_account_id === currentAccount?.id);

  // 드래그 핸들러
  const onComposeMouseDown = (e) => {
    if (e.target.closest("input,textarea,button,select")) return;
    setIsDraggingCompose(true);
    const rect = composeRef.current?.getBoundingClientRect();
    dragOffset.current = { x: e.clientX - (rect?.left || 0), y: e.clientY - (rect?.top || 0) };
    e.preventDefault();
  };
  useEffect(() => {
    const onMove = (e) => {
      if (!isDraggingCompose) return;
      setComposePos({ x: e.clientX - dragOffset.current.x, y: e.clientY - dragOffset.current.y });
    };
    const onUp = () => setIsDraggingCompose(false);
    if (isDraggingCompose) {
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    }
    return () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
  }, [isDraggingCompose]);

  const sysNotifs = (notifications || []).filter(n => n.icon !== "💬" && n.icon !== "📤" && n.icon !== "📩");

  return (
    <>
      <div style={{ width: w, background: T.sidebarBg, borderRight: `1px solid ${T.border}`, padding: isCollapsed ? "24px 0" : "24px 0", display:"flex", flexDirection:"column", position: "fixed", top: 0, bottom: 0, left: 0, zIndex: 50, transition: "width .2s cubic-bezier(.4,0,.2,1)", overflow: "hidden" }}>
        {/* 로고 + collapse 버튼 */}
        <div style={{ padding: isCollapsed ? "0 0 18px" : "0 16px 18px", borderBottom: `1px solid ${T.border}`, display:"flex", alignItems:"center", justifyContent: isCollapsed ? "center" : "space-between" }}>
          <div role="button" tabIndex={0} onKeyDown={e=>(e.key==="Enter"||e.key===" ")&&onGoHome()} onClick={onGoHome} style={{ display:"flex", alignItems:"center", gap: isCollapsed ? 0 : 10, cursor: "pointer" }} title="프로젝트 홈">
            <img src={LOGO_URL} alt="W" style={{ width:30, height:30, objectFit:"contain", flexShrink:0 }} />
            {!isCollapsed && <span style={{ color: T.text, fontWeight: 800, fontSize: 14 }}>Workend</span>}
          </div>
          {!isCollapsed && (
            <button onClick={() => onCollapse && onCollapse(true)} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", padding: 3, fontSize: 12 }} title="사이드바 접기">◀</button>
          )}
        </div>
        {isCollapsed && (
          <button onClick={() => onCollapse && onCollapse(false)} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", padding: "8px", fontSize: 12, display:"flex", alignItems:"center", justifyContent: "center" }} title="사이드바 펼치기">▶</button>
        )}
        {!isCollapsed && extra && <div style={{ padding: "0 16px" }}>{extra}</div>}
        {projectInfo && !isCollapsed && (
          <div style={{ padding: "12px 8px", borderBottom: `1px solid ${T.border}` }}>
            <div style={{ padding: "9px 10px", background: `${T.accent}12`, borderRadius: 9, border: `1px solid ${T.accent}33` }}>
              <p style={{ color: T.accent, fontSize: 12, fontWeight: 700, marginBottom: 3, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{projectInfo.name}</p>
              <div style={{ background: T.border2, borderRadius: 100, height: 2 }}>
                <div style={{ width: `${projectInfo.pct}%`, height: "100%", background: T.accent, borderRadius: 100 }} />
              </div>
              <p style={{ color: T.textMuted, fontSize: 10, marginTop: 3 }}>{projectInfo.pct}% 완료</p>
            </div>
          </div>
        )}
        <div style={{ padding: isCollapsed ? "12px 4px" : "12px 8px", flex: 1 }}>
          {(() => {
            let lastGroup = null;
            return items.map(it => {
              const showDivider = !isCollapsed && it.group && it.group !== lastGroup;
              lastGroup = it.group || lastGroup;
              return (
                <div key={it.id}>
                  {showDivider && (
                    <div style={{ padding: "8px 12px 4px", color: T.textMuted, fontSize: 9, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", marginTop: lastGroup !== it.group ? 4 : 0 }}>
                      {it.group}
                    </div>
                  )}
                  <div onClick={() => onItemClick && onItemClick(it.id)} title={collapsed ? it.label : ""} role="button" tabIndex={0} onKeyDown={e=>(e.key==="Enter"||e.key===" ")&&onItemClick&&onItemClick(it.id)} style={{
                    display:"flex", alignItems:"center", gap: isCollapsed ? 0 : 10,
                    padding: isCollapsed ? "10px 0" : "8px 12px", borderRadius: 8, cursor: "pointer", marginBottom: 2,
                    justifyContent: isCollapsed ? "center" : "flex-start",
                    background: activeItem === it.id ? `${T.accent}18` : "transparent",
                    border: activeItem === it.id ? `1px solid ${T.accent}33` : "1px solid transparent",
                    transition: "all .15s",
                  }}>
                    <span style={{ fontSize: 14, flexShrink: 0 }}>{it.icon}</span>
                    {!collapsed && <span style={{ color: activeItem === it.id ? T.accent : T.textSub, fontSize: 13, fontWeight: activeItem === it.id ? 700 : 400 }}>{it.label}</span>}
                  </div>
                </div>
              );
            });
          })()}
        </div>
        {/* 하단 영역 */}
        <div style={{ padding: isCollapsed ? "12px 4px" : "12px 14px", borderTop: `1px solid ${T.border}` }}>

          <div onClick={() => setShowProfile(s => !s)} title="내 정보" style={{ display:"flex", alignItems:"center", gap: isCollapsed ? 0 : 8, justifyContent: isCollapsed ? "center" : "flex-start", padding: isCollapsed ? "8px 0" : "7px 6px", borderRadius: 8, cursor: "pointer", marginBottom: 6 }}>
            <div style={{ width: 26, height: 26, borderRadius: "50%", background: T.accent, display:"flex", alignItems:"center", justifyContent: "center", fontSize: 11, color: "#fff", fontWeight: 700, flexShrink: 0 }}>{(loginName || "?")[0]}</div>
            {!collapsed && <span style={{ color: T.textSub, fontSize: 12, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", maxWidth: 90 }}>{loginName}</span>}
          </div>
          <div style={{ display:"flex", alignItems:"center", gap: 6, justifyContent: isCollapsed ? "center" : "space-between" }}>
            <ThemeToggle T={T} dark={dark} setDark={setDark} />
            {!collapsed && onLogout && (
              <button onClick={onLogout} style={{ flex: 1, display:"flex", alignItems:"center", justifyContent: "center", gap: 5, padding: "6px 0", background: "transparent", border: `1px solid ${T.border2}`, borderRadius: 8, color: T.textSub, fontSize: 11, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = T.danger; e.currentTarget.style.color = T.danger; e.currentTarget.style.background = `${T.danger}10`; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = T.border2; e.currentTarget.style.color = T.textSub; e.currentTarget.style.background = "transparent"; }}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" /></svg>
                로그아웃
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 쪽지 상세 모달 */}
      {selectedMail && (
        <div onClick={() => setSelectedMail(null)} style={{ position: "fixed", inset: 0, zIndex: 500, background: "rgba(0,0,0,.55)", display:"flex", alignItems:"center", justifyContent: "center", padding: 24 }}>
          <div onClick={e => e.stopPropagation()} style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 16, width: "100%", maxWidth: 480, boxShadow: "0 24px 80px rgba(0,0,0,.4)", overflow: "hidden" }}>
            <div style={{ padding: "14px 18px", background: `linear-gradient(135deg,#7c6af7,#a855f7)`, display:"flex", alignItems:"center", justifyContent: "space-between" }}>
              <span style={{ color: "#fff", fontSize: 13, fontWeight: 700 }}>✉️ 쪽지 상세</span>
              <button onClick={() => setSelectedMail(null)} style={{ background: "none", border: "none", color: "#fff", cursor: "pointer", fontSize: 18, opacity: .8 }}>×</button>
            </div>
            <div style={{ padding: "18px 20px" }}>
              {[
                ["발신", `${selectedMail.from}${selectedMail.team ? ` (${selectedMail.team})` : ""}`],
                ["수신", selectedMail.to || "전체"],
                ["제목", selectedMail.subject],
                ["시간", selectedMail.sentAt],
              ].map(([k, v]) => (
                <div key={k} style={{ display: "flex", gap: 10, marginBottom: 8, paddingBottom: 8, borderBottom: `1px solid ${T.border}` }}>
                  <span style={{ color: T.textMuted, fontSize: 11, fontWeight: 700, minWidth: 32 }}>{k}</span>
                  <span style={{ color: T.text, fontSize: 12 }}>{v}</span>
                </div>
              ))}
              <div style={{ marginTop: 12, padding: "12px 14px", background: T.surfaceHover, borderRadius: 9, border: `1px solid ${T.border}` }}>
                <p style={{ color: T.text, fontSize: 13, lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{selectedMail.body}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 알림 패널 */}

      {showCompose && (
        <div ref={composeRef}
          style={{
            position: "fixed",
            right: composePos.x !== null ? "auto" : 24,
            bottom: composePos.y !== null ? "auto" : 24,
            left: composePos.x !== null ? composePos.x : "auto",
            top: composePos.y !== null ? composePos.y : "auto",
            width: 540, zIndex: 600,
            background: T.surface, border: `1px solid ${T.border}`,
            borderRadius: 14, boxShadow: "0 12px 48px rgba(0,0,0,.35)",
            overflow: "hidden", display:"flex", flexDirection:"column",
          }}>
          {/* 헤더 — 드래그 핸들 */}
          <div onMouseDown={onComposeMouseDown}
            style={{ padding: "10px 14px", background: `linear-gradient(135deg,${T.accent},${T.accentSub})`, display:"flex", alignItems:"center", justifyContent: "space-between", cursor: isDraggingCompose ? "grabbing" : "grab", userSelect: "none" }}>
            <span style={{ color: "#fff", fontSize: 12, fontWeight: 700 }}>✎ 새 쪽지</span>
            <button onClick={() => setShowCompose(false)} style={{ background: "none", border: "none", color: "#fff", cursor: "pointer", fontSize: 18, opacity: .8 }}>×</button>
          </div>
          {/* 본문 */}
          <ComposeBody T={T} loginName={loginName} currentAccount={currentAccount} projectMembers={projectMembers}
            onSend={async (mail) => {
              try {
                await sbSendMessage({
                  fromAccountId: currentAccount.id,
                  fromName: loginName,
                  toAccountId: mail.toAccountId,
                  toName: mail.to,
                  subject: mail.subject,
                  body: mail.body,
                  team: mail.team || "",
                });
                setDbMessages(prev => [{
                  id: uid(), from_account_id: currentAccount.id, from_name: loginName,
                  to_account_id: mail.toAccountId, to_name: mail.to,
                  subject: mail.subject, body: mail.body,
                  sent_at: new Date().toISOString(), read: false,
                }, ...prev]);
                setShowCompose(false);
                if (onAddNotif) onAddNotif(`📤 ${mail.to}에게 쪽지를 보냈습니다.`, "📤");
              } catch (e) {
                alert("쪽지 전송 실패: " + e.message);
              }
            }} />
        </div>
      )}

      {/* 프로필 편집 모달 */}
      {showProfile && (
        <div onClick={() => setShowProfile(false)} style={{ position:"fixed", inset:0, zIndex:300, background:"rgba(0,0,0,.5)", display:"flex", alignItems:"center", justifyContent:"center" }}>
          <div onClick={e => e.stopPropagation()} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:16, padding:28, width:380, boxShadow:"0 16px 60px rgba(0,0,0,.3)" }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:20 }}>
              <h3 style={{ color:T.text, fontSize:16, fontWeight:700 }}>내 정보</h3>
              <button onClick={() => setShowProfile(false)} style={{ background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:18 }}>×</button>
            </div>
            <div style={{ textAlign:"center", marginBottom:16 }}>
              <div style={{ width:56, height:56, borderRadius:"50%", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:24, color:"#fff", fontWeight:700, margin:"0 auto 6px" }}>{(profileName||loginName||"?")[0]}</div>
              <p style={{ color:T.text, fontSize:14, fontWeight:700, marginBottom:2 }}>{profileName || loginName}</p>
              <span style={{ fontSize:10, padding:"1px 8px", borderRadius:100, background: isProfessor ? `${T.accent}15` : `${T.success}12`, color: isProfessor ? T.accent : T.success, fontWeight:700 }}>{isProfessor ? "👨‍🏫 교수" : "🎓 학생"}</span>
            </div>
            {/* 이름 */}
            <div style={{ marginBottom:10 }}>
              <label style={{ display:"block", color:T.textSub, fontSize:10, fontWeight:700, marginBottom:4, textTransform:"uppercase", letterSpacing:.5 }}>이름</label>
              <input value={profileName} onChange={e => setProfileName(e.target.value)} placeholder="홍길동"
                style={{ width:"100%", padding:"8px 11px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:7, color:T.text, fontSize:12, outline:"none", boxSizing:"border-box", fontFamily:"inherit" }} />
            </div>
            {/* 이메일 */}
            <div style={{ marginBottom:10 }}>
              <label style={{ display:"block", color:T.textSub, fontSize:10, fontWeight:700, marginBottom:4, textTransform:"uppercase", letterSpacing:.5 }}>이메일 (선택)</label>
              <input value={profileEmail} onChange={e => setProfileEmail(e.target.value)} placeholder="your@email.com"
                style={{ width:"100%", padding:"8px 11px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:7, color:T.text, fontSize:12, outline:"none", boxSizing:"border-box", fontFamily:"inherit" }} />
            </div>
            {/* 학생 전용: 학번·학교·학과 */}
            {!isProfessor && (
              <>
                <div style={{ marginBottom:10 }}>
                  <label style={{ display:"block", color:T.textSub, fontSize:10, fontWeight:700, marginBottom:4, textTransform:"uppercase", letterSpacing:.5 }}>학번 (선택)</label>
                  <input value={profileStudentId} onChange={e => setProfileStudentId(e.target.value)} placeholder="예: 20211234"
                    style={{ width:"100%", padding:"8px 11px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:7, color:T.text, fontSize:12, outline:"none", boxSizing:"border-box", fontFamily:"inherit" }} />
                </div>
                <div style={{ marginBottom:10 }}>
                  <label style={{ display:"block", color:T.textSub, fontSize:10, fontWeight:700, marginBottom:4, textTransform:"uppercase", letterSpacing:.5 }}>학교 (선택)</label>
                  <input value={profileSchool} onChange={e => setProfileSchool(e.target.value)} placeholder="예: 아주대학교"
                    style={{ width:"100%", padding:"8px 11px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:7, color:T.text, fontSize:12, outline:"none", boxSizing:"border-box", fontFamily:"inherit" }} />
                </div>
                <div style={{ marginBottom:10 }}>
                  <label style={{ display:"block", color:T.textSub, fontSize:10, fontWeight:700, marginBottom:4, textTransform:"uppercase", letterSpacing:.5 }}>학과 (선택)</label>
                  <input value={profileDept} onChange={e => setProfileDept(e.target.value)} placeholder="예: 컴퓨터공학과"
                    style={{ width:"100%", padding:"8px 11px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:7, color:T.text, fontSize:12, outline:"none", boxSizing:"border-box", fontFamily:"inherit" }} />
                </div>
              </>
            )}
            <button onClick={async () => {
              if (!profileName.trim()) { alert("이름을 입력해주세요."); return; }
              setProfileSaving(true);
              try {
                const row = { name: profileName.trim(), email: profileEmail.trim() };
                if (!isProfessor) {
                  row.student_id = profileStudentId.trim();
                  // school/department 컬럼 있으면 저장 (없으면 무시)
                  try { await supabase.from("accounts").update({ school: profileSchool.trim(), department: profileDept.trim() }).eq("id", currentAccount.id); } catch {}
                }
                await supabase.from("accounts").update(row).eq("id", currentAccount.id);
                setShowProfile(false);
              } catch(e) { alert("저장 실패: " + e.message); }
              finally { setProfileSaving(false); }
            }} disabled={profileSaving} style={{ width:"100%", padding:"10px", background:profileSaving ? T.border2 : `linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:8, color: profileSaving ? T.textMuted : "#fff", fontSize:13, fontWeight:700, cursor: profileSaving ? "default" : "pointer", fontFamily:"inherit", marginTop:4 }}>
              {profileSaving ? "저장 중..." : "💾 저장"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function ProjCard({ T, project, currentAccount, onClick, onDelete, folders = [], onMoveToFolder, onRemoveFromFolder }) {
  const total   = project.procedures.reduce((a, s) => a + s.tasks.length, 0);
  const done    = project.procedures.reduce((a, s) => a + s.tasks.filter(t => t.status === "done").length, 0);
  const pct     = total ? Math.round(done / total * 100) : 0;
  const isOwner = currentAccount && project.ownerAccountId === currentAccount.id;
  const [hov, setHov]         = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  // 현재 속한 폴더
  const currentFolder = folders.find(f => f.projectIds?.includes(project.id));

  // 메뉴 외부 클릭 닫기
  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  return (
    <div style={{ position: "relative" }}>
      {confirm && (
        <div onClick={e => e.stopPropagation()} style={{ position: "absolute", inset: 0, zIndex: 10, borderRadius: 16, background: T.surface, border: `2px solid ${T.danger}55`, display:"flex", flexDirection:"column", alignItems: "center", justifyContent: "center", padding: "24px 20px" }}>
          <div style={{ fontSize: 28, marginBottom: 10 }}>⚠️</div>
          <p style={{ color: T.text, fontSize: 13, fontWeight: 700, textAlign: "center", marginBottom: 6 }}>프로젝트를 삭제할까요?</p>
          <p style={{ color: T.textSub, fontSize: 11, textAlign: "center", marginBottom: 18, lineHeight: 1.5 }}><strong style={{ color: T.danger }}>{project.name}</strong>의<br/>모든 데이터가 영구 삭제됩니다.</p>
          <div style={{ display: "flex", gap: 8, width: "100%" }}>
            <button onClick={() => setConfirm(false)} style={{ flex: 1, padding: "8px 0", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 8, color: T.textSub, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>취소</button>
            <button onClick={() => { setConfirm(false); onDelete(); }} style={{ flex: 1, padding: "8px 0", background: T.danger, border: "none", borderRadius: 8, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>삭제</button>
          </div>
        </div>
      )}
      <div onClick={onClick} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
        style={{ background: T.card, border: `1px solid ${hov ? T.accent : T.border}`, borderRadius: 16, padding: 22, cursor: "pointer", position: "relative", transition: "all .2s", transform: hov ? "translateY(-2px)" : "translateY(0)", boxShadow: hov ? `0 8px 32px ${T.accent}22` : "none" }}>

        {/* 점 세개 메뉴 버튼 */}
        <div ref={menuRef} style={{ position: "absolute", top: 10, right: 10 }}>
          <button onClick={e => { e.stopPropagation(); setMenuOpen(v => !v); }}
            style={{ width: 28, height: 28, background: menuOpen ? T.surfaceHover : "transparent", border: "none", borderRadius: 6, color: T.textMuted, cursor: "pointer", display:"flex", alignItems:"center", justifyContent:"center", fontSize: 16, lineHeight:1 }}
            onMouseEnter={e => e.currentTarget.style.background = T.surfaceHover}
            onMouseLeave={e => { if (!menuOpen) e.currentTarget.style.background = "transparent"; }}>
            ⋮
          </button>
          {menuOpen && (
            <div onClick={e => e.stopPropagation()} style={{ position: "absolute", right: 0, top: 32, zIndex: 50, background: T.surface, border: `1px solid ${T.border}`, borderRadius: 10, boxShadow: "0 8px 32px rgba(0,0,0,.2)", minWidth: 180, overflow: "hidden" }}>
              {/* 폴더 이동 */}
              {folders.length > 0 && (
                <>
                  <div style={{ padding: "8px 14px 4px", color: T.textMuted, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: .5 }}>폴더로 이동</div>
                  {folders.map(f => {
                    const inThisFolder = f.projectIds?.includes(project.id);
                    return (
                      <button key={f.id} onClick={() => {
                        if (inThisFolder) { if (onRemoveFromFolder) onRemoveFromFolder(f.id, project.id); }
                        else { if (onMoveToFolder) onMoveToFolder(f.id, project.id, currentFolder?.id); }
                        setMenuOpen(false);
                      }} style={{ width: "100%", padding: "8px 14px", background: inThisFolder ? `${T.accent}10` : "transparent", border: "none", textAlign: "left", color: inThisFolder ? T.accent : T.text, fontSize: 12, cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", gap: 8 }}
                        onMouseEnter={e => e.currentTarget.style.background = `${T.accent}10`}
                        onMouseLeave={e => e.currentTarget.style.background = inThisFolder ? `${T.accent}10` : "transparent"}>
                        <span>📁</span> {f.name} {inThisFolder ? "✓" : ""}
                      </button>
                    );
                  })}
                  <div style={{ height: 1, background: T.border, margin: "4px 0" }} />
                </>
              )}
              {/* 삭제 */}
              {isOwner && (
                <button onClick={() => { setMenuOpen(false); setConfirm(true); }}
                  style={{ width: "100%", padding: "8px 14px", background: "transparent", border: "none", textAlign: "left", color: T.danger, fontSize: 12, cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", gap: 8 }}
                  onMouseEnter={e => e.currentTarget.style.background = `${T.danger}10`}
                  onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                  <span>🗑</span> 프로젝트 삭제
                </button>
              )}
            </div>
          )}
        </div>

        <div style={{ display:"flex", alignItems:"center", gap: 8, marginBottom: 10 }}>
          <span style={{ fontSize: 26 }}>📄</span>
          <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 100, fontWeight: 700, background: isOwner ? `${T.accent}15` : `${T.success}12`, color: isOwner ? T.accent : T.success }}>{isOwner ? "오너" : "구성원"}</span>
          {currentFolder && <span style={{ fontSize: 9, padding: "1px 6px", borderRadius: 100, background: T.surfaceHover, color: T.textMuted, border: `1px solid ${T.border}` }}>📁 {currentFolder.name}</span>}
        </div>
        <h3 style={{ color: T.text, fontSize: 15, fontWeight: 700, marginBottom: 3 }}>{project.name}</h3>
        <p style={{ color: T.textMuted, fontSize: 12, marginBottom: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{project.topic || "대주제 미설정"}</p>
        <div style={{ background: T.border, borderRadius: 100, height: 3, marginBottom: 6 }}>
          <div style={{ width: `${pct}%`, height: "100%", background: `linear-gradient(90deg,${T.accent},${T.accentSub})`, borderRadius: 100, transition: "width .6s" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ color:T.textSub, fontSize:11 }}>진행률 {pct}%</span>
          <span style={{ color:T.textSub, fontSize:11 }}>{project.members.length}명</span>
        </div>
      </div>
    </div>
  );
}

// ─── ONBOARD ─────────────────────────────────────────────
function OnboardScreen({ T, step, data, setData, onNext, onBack, onGoHome, loginName, loading = false,
  realtimeDraftCode, realtimeDraftId, draftParticipants = [], isOwnerDraft = true,
  onCreateRealtimeDraft, onJoinRealtimeDraft }) {
  const steps = ["팀원 설정", "프로젝트 이름", "대주제 설정", "절차 선택", "역할 분담"];
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [copied, setCopied] = useState(false);
  const [creatingDraft, setCreatingDraft] = useState(false);

  // 팀장: 처음 진입 시 자동으로 Realtime draft 생성
  useEffect(() => {
    if (isOwnerDraft && !realtimeDraftId && onCreateRealtimeDraft) {
      setCreatingDraft(true);
      onCreateRealtimeDraft().finally(() => setCreatingDraft(false));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCopyCode = () => {
    if (!realtimeDraftCode) return;
    navigator.clipboard.writeText(realtimeDraftCode).then(() => {
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleJoin = async () => {
    if (!joinCode.trim() || !onJoinRealtimeDraft) return;
    setJoining(true);
    await onJoinRealtimeDraft(joinCode.trim());
    setJoining(false);
  };

  // 임시저장 상태 표시용 — 프로젝트 이름이 있으면 저장 중으로 표시
  const hasDraft = !!(data.projectName || data.members?.length || data.topic);

  return (
    <div style={{ minHeight: "100vh", background: T.bg, display: "flex", fontFamily: "'Pretendard','Apple SD Gothic Neo',sans-serif" }}>
      <div style={{ width: 260, background: T.sidebarBg, borderRight: `1px solid ${T.border}`, padding: "40px 24px", display:"flex", flexDirection:"column" }}>
        {/* 로고 — 클릭하면 홈으로 */}
        <div
          onClick={onGoHome}
          title="홈으로 돌아가기"
          style={{ display:"flex", alignItems:"center", gap: 10, marginBottom: 16, cursor: "pointer", padding: "6px 8px", borderRadius: 8, transition: "background .15s" }}
          onMouseEnter={e => e.currentTarget.style.background = `rgba(124,106,247,0.1)`}
          onMouseLeave={e => e.currentTarget.style.background = "transparent"}
        >
          <img src={LOGO_URL} alt="W" style={{ width:30, height:30, objectFit:"contain", flexShrink:0 }} />
          <span style={{ color: T.text, fontWeight: 800, fontSize: 14 }}>Workend</span>
        </div>

        {/* 임시저장 상태 배지 */}
        <div style={{ marginBottom: 24, padding: "8px 10px", borderRadius: 8, background: hasDraft ? `${T.accent}12` : T.surfaceHover, border: `1px solid ${hasDraft ? T.accent + "44" : T.border2}`, display:"flex", alignItems:"center", gap: 7 }}>
          <span style={{ fontSize: 13 }}>{hasDraft ? "💾" : "📄"}</span>
          <div style={{ flex:1, minWidth:0 }}>
            <p style={{ color: hasDraft ? T.accent : T.textMuted, fontSize: 11, fontWeight: hasDraft ? 700 : 400 }}>
              {hasDraft ? "자동 저장 중" : "새 프로젝트"}
            </p>
            {hasDraft && data.projectName && (
              <p style={{ color: T.textMuted, fontSize: 10, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{data.projectName}</p>
            )}
          </div>
        </div>

        {/* 실시간 공동 작업 패널 */}
        {realtimeDraftId && isOwnerDraft && (
          <div style={{ marginBottom: 16, padding: "12px 12px", borderRadius: 10, background: `${T.accent}10`, border: `1px solid ${T.accent}44` }}>
            <p style={{ color: T.accent, fontSize: 11, fontWeight: 700, marginBottom: 8 }}>🔗 팀원 초대 코드</p>
            <div style={{ display:"flex", alignItems:"center", gap: 6, marginBottom: 8 }}>
              <span style={{ flex: 1, color: T.accent, fontSize: 18, fontWeight: 900, letterSpacing: 4, fontFamily: "monospace", background: T.surface, borderRadius: 7, padding: "6px 10px", textAlign: "center" }}>{realtimeDraftCode}</span>
              <button onClick={handleCopyCode} style={{ padding: "6px 10px", background: copied ? T.success : T.accent, border: "none", borderRadius: 7, color: "#fff", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>{copied ? "✓" : "복사"}</button>
            </div>
            <p style={{ color: T.textMuted, fontSize: 9, lineHeight: 1.5 }}>팀원에게 이 코드를 공유하세요. 팀원이 코드를 입력하면 실시간으로 함께 설정할 수 있습니다.</p>
            {/* 참가 중인 팀원 표시 */}
            {draftParticipants.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <p style={{ color: T.textMuted, fontSize: 9, fontWeight: 700, marginBottom: 5 }}>참가 중 ({draftParticipants.length}명)</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {draftParticipants.map((p, i) => (
                    <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 7px", background: T.surface, border: `1px solid ${T.success}44`, borderRadius: 100, fontSize: 10, color: T.success }}>
                      <span style={{ width: 6, height: 6, borderRadius: "50%", background: T.success, display: "inline-block" }} />
                      {p.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 팀원: 초대 코드 입력 (Realtime draft에 미참가 상태) */}
        {!realtimeDraftId && !isOwnerDraft && (
          <div style={{ marginBottom: 16, padding: "12px", borderRadius: 10, background: T.surfaceHover, border: `1px solid ${T.border2}` }}>
            <p style={{ color: T.textSub, fontSize: 11, fontWeight: 700, marginBottom: 8 }}>🔗 공동 작업 참가</p>
            <div style={{ display: "flex", gap: 5 }}>
              <input value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} onKeyDown={e => e.key === "Enter" && handleJoin()} placeholder="초대 코드 입력"
                style={{ flex: 1, padding: "6px 9px", background: T.surface, border: `1px solid ${T.border2}`, borderRadius: 7, color: T.text, fontSize: 12, outline: "none", fontFamily: "inherit", letterSpacing: 2, fontWeight: 700 }} />
              <button onClick={handleJoin} disabled={joining || !joinCode.trim()} style={{ padding: "6px 10px", background: T.accent, border: "none", borderRadius: 7, color: "#fff", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>{joining ? "..." : "참가"}</button>
            </div>
          </div>
        )}

        {/* 공동 작업 중 (팀원) */}
        {realtimeDraftId && !isOwnerDraft && (
          <div style={{ marginBottom: 16, padding: "10px 12px", borderRadius: 10, background: `${T.success}10`, border: `1px solid ${T.success}44` }}>
            <p style={{ color: T.success, fontSize: 11, fontWeight: 700, marginBottom: 3 }}>✅ 공동 작업 중</p>
            <p style={{ color: T.textMuted, fontSize: 9 }}>팀장의 설정이 실시간으로 반영됩니다.</p>
          </div>
        )}

        <p style={{ color: T.textMuted, fontSize: 10, marginBottom: 14, textTransform: "uppercase", letterSpacing: 1 }}>설정 단계</p>
        {steps.map((s, i) => (
          <div key={i} style={{ display:"flex", alignItems:"center", gap: 10, padding: "9px 10px", borderRadius: 8, marginBottom: 2, background: i === step ? `${T.accent}15` : "transparent" }}>
            <div style={{ width: 22, height: 22, borderRadius: "50%", background: i < step ? T.accent : i === step ? T.accent : T.border2, display:"flex", alignItems:"center", justifyContent: "center", fontSize: 10, color: "#fff", fontWeight: 700, flexShrink: 0 }}>{i < step ? "✓" : i + 1}</div>
            <span style={{ color: i <= step ? T.text : T.textMuted, fontSize: 13, fontWeight: i === step ? 700 : 400 }}>{s}</span>
          </div>
        ))}

        {/* 홈으로 버튼 (하단) */}
        <div style={{ marginTop: "auto", paddingTop: 24 }}>
          <button onClick={onGoHome} style={{ width: "100%", display:"flex", alignItems:"center", gap: 7, padding: "8px 12px", background: "transparent", border: `1px solid ${T.border2}`, borderRadius: 8, color: T.textMuted, fontSize: 12, cursor: "pointer", fontFamily: "inherit", transition: "all .15s" }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = T.danger; e.currentTarget.style.color = T.danger; e.currentTarget.style.background = `${T.danger}08`; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = T.border2; e.currentTarget.style.color = T.textMuted; e.currentTarget.style.background = "transparent"; }}>
            ← 작성 취소하고 홈으로
          </button>
        </div>
      </div>
      <div style={{ flex: 1, display:"flex", alignItems:"center", justifyContent: "center", padding: 48 }}>
        <div style={{ width: "100%", maxWidth: step === 3 ? 900 : 640 }}>
          {step === 0 && <OStep2 T={T} data={data} setData={setData} loginName={loginName} />}
          {step === 1 && <OStep1 T={T} data={data} setData={setData} loginName={loginName} />}
          {step === 2 && <OStep3 T={T} data={data} setData={setData} />}
          {step === 3 && <OStep4 T={T} data={data} setData={setData} />}
          {step === 4 && (
            <>
              <OStep5 T={T} data={data} setData={setData} />
              {/* 최종 요약 확인 */}
              <div style={{ marginTop:24, background:T.surface, border:`1px solid ${T.accent}33`, borderRadius:14, padding:"18px 22px" }}>
                <h3 style={{ color:T.accent, fontSize:13, fontWeight:800, marginBottom:12 }}>📋 프로젝트 최종 확인</h3>
                <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  {[
                    ["프로젝트명", data.projectName || "미입력"],
                    ["과목명",    data.courseName  || "미입력"],
                    ["대주제",    data.topic       || "미입력"],
                    ["기간",      `${data.startDate||"?"} ~ ${data.endDate||"?"}`],
                    ["지도교수",  data.advisorName || data.advisorUsername || "미지정"],
                  ].map(([k,v]) => (
                    <div key={k} style={{ display:"flex", gap:10, paddingBottom:7, borderBottom:`1px solid ${T.border}` }}>
                      <span style={{ color:T.textMuted, fontSize:12, minWidth:72, flexShrink:0 }}>{k}</span>
                      <span style={{ color:T.text, fontSize:12, fontWeight:k==="프로젝트명"?700:400 }}>{v}</span>
                    </div>
                  ))}
                  <div style={{ display:"flex", gap:10, paddingBottom:7, borderBottom:`1px solid ${T.border}` }}>
                    <span style={{ color:T.textMuted, fontSize:12, minWidth:72, flexShrink:0 }}>팀원</span>
                    <div style={{ display:"flex", flexWrap:"wrap", gap:4 }}>
                      {(data.members||[]).length > 0
                        ? (data.members||[]).map(m => (
                          <span key={m.id} style={{ fontSize:11, padding:"1px 7px", borderRadius:100, background:`${T.accent}15`, color:T.accent }}>{m.name}</span>
                        ))
                        : <span style={{ color:T.textMuted, fontSize:12 }}>미초대</span>}
                    </div>
                  </div>
                  <div style={{ display:"flex", gap:10, paddingBottom:7, borderBottom:`1px solid ${T.border}` }}>
                    <span style={{ color:T.textMuted, fontSize:12, minWidth:72, flexShrink:0 }}>절차</span>
                    <span style={{ color:T.text, fontSize:12 }}>
                      {(data.procedures||[]).length > 0 ? (data.procedures||[]).map(p=>p.name).join(" → ") : "미설정"}
                    </span>
                  </div>
                  {/* 역할 배정 요약 */}
                  <div style={{ display:"flex", gap:10 }}>
                    <span style={{ color:T.textMuted, fontSize:12, minWidth:72, flexShrink:0 }}>역할 배정</span>
                    <div style={{ display:"flex", flexDirection:"column", gap:3 }}>
                      {(data.members||[]).map(m => {
                        const a = (data.roleAssignments||{})[m.id] || {};
                        const roles = data.roles || BASE_ROLES.map(r=>({...r}));
                        const lead = roles.find(r=>r.id===a.lead);
                        const supports = [a.support1, a.support2, a.support3].filter(Boolean).map(id=>roles.find(r=>r.id===id)).filter(Boolean);
                        return (
                          <div key={m.id} style={{ display:"flex", alignItems:"center", gap:5 }}>
                            <span style={{ fontSize:11, color:T.textSub, minWidth:60 }}>{m.name}</span>
                            {lead && <span style={{ fontSize:9, padding:"1px 6px", borderRadius:100, background:`${T.accent}18`, color:T.accent, fontWeight:700 }}>🌟 리드 {lead.icon} {lead.name}</span>}
                            {supports.map((s,i) => <span key={i} style={{ fontSize:9, padding:"1px 6px", borderRadius:100, background:`${T.success}15`, color:T.success, fontWeight:700 }}>🤝 {s.icon} {s.name}</span>)}
                            {!lead && supports.length===0 && <span style={{ fontSize:9, color:T.textMuted }}>미배정</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
          <div style={{ display: "flex", gap: 10, marginTop: 28 }}>
            <button onClick={onBack} disabled={loading} style={{ padding: "11px 24px", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 8, color: T.textSub, fontSize: 13, cursor: loading ? "default" : "pointer", fontFamily: "inherit", fontWeight: 600 }}>← 이전</button>
            <button onClick={onNext} disabled={loading} style={{ flex: 1, padding: "11px 24px", border: "none", borderRadius: 8, background: loading ? T.border2 : `linear-gradient(135deg,${T.accent},${T.accentSub})`, color: loading ? T.textMuted : "#fff", fontSize: 13, fontWeight: 700, cursor: loading ? "default" : "pointer", fontFamily: "inherit" }}>
              {loading && step === 4
                ? "생성 중..."
                : step === 4 && realtimeDraftId && !isOwnerDraft
                  ? "⏳ 팀장 생성 대기 중"
                  : step === 4
                    ? "🚀 프로젝트 생성"
                    : "다음 →"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SH({ T, n, title, sub }) {
  return (
    <div style={{ marginBottom: 28 }}>
      <p style={{ color: T.accent, fontSize: 11, fontWeight: 700, marginBottom: 6, textTransform: "uppercase", letterSpacing: 1 }}>Step {n}</p>
      <h2 style={{ color: T.text, fontSize: 24, fontWeight: 800, marginBottom: 6 }}>{title}</h2>
      <p style={{ color:T.textSub, fontSize:13 }}>{sub}</p>
    </div>
  );
}

function OStep1({ T, data, setData, loginName }) {
  const todayDefault = new Date().toISOString().slice(0,10);
  const monthDefault = (() => { const d = new Date(); d.setMonth(d.getMonth()+1); return d.toISOString().slice(0,10); })();

  const [projectName, setProjectName] = useState(data.projectName || "");
  const [startDate, setStartDate] = useState(data.startDate || todayDefault);
  const [endDate, setEndDate] = useState(data.endDate || monthDefault);
  const [advisorId, setAdvisorId] = useState(data.advisorUsername || "");
  const [advisorChecking, setAdvisorChecking] = useState(false);
  const [advisorStatus, setAdvisorStatus] = useState(null);
  const [advisorName, setAdvisorName] = useState(data.advisorName || "");
  const [advisorFolders, setAdvisorFolders] = useState([]);
  const [selectedFolderId, setSelectedFolderId] = useState(data.profFolderId || null);
  const [courseName, setCourseName] = useState(data.courseName || "");

  const syncCourseName = (val) => {
    setCourseName(val);
    setData(d => ({ ...d, courseName: val }));
    // 교수가 이미 확인된 상태에서 과목명 변경 시 폴더 플래그 즉시 업데이트
    if (advisorStatus === "ok" && val.trim()) {
      const matched = advisorFolders.find(f => f.name === val.trim());
      if (matched) {
        setSelectedFolderId(matched.id);
        setData(d => ({ ...d, profFolderId: matched.id, profFolderCreate: false }));
      } else {
        setSelectedFolderId("__new__");
        setData(d => ({ ...d, profFolderId: null, profFolderCreate: true, profFolderName: val.trim(), profAdvisorId: d.advisorAccountId }));
      }
    }
  };

  useEffect(() => {
    setData(d => ({
      ...d,
      startDate: d.startDate || todayDefault,
      endDate:   d.endDate   || monthDefault,
    }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (data.projectName !== undefined && data.projectName !== projectName) setProjectName(data.projectName);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.projectName]);
  useEffect(() => { if (data.startDate !== undefined) setStartDate(data.startDate || todayDefault); }, [data.startDate]);
  useEffect(() => { if (data.endDate   !== undefined) setEndDate  (data.endDate   || monthDefault); }, [data.endDate]);

  const syncName = (val) => setData(d => ({ ...d, projectName: val }));
  const syncDate = (key, val) => setData(d => ({ ...d, [key]: val }));

  const checkAdvisor = async () => {
    if (!advisorId.trim()) return;
    setAdvisorChecking(true); setAdvisorStatus(null); setAdvisorFolders([]); setSelectedFolderId(null);
    try {
      const { data: acc } = await supabase
        .from("accounts").select("id, name, account_type").eq("username", advisorId.trim()).maybeSingle();
      if (!acc) { setAdvisorStatus("err"); setAdvisorName(""); setData(d => ({ ...d, advisorAccountId: null, advisorName: "", advisorUsername: advisorId })); return; }
      if (acc.account_type !== "professor") { setAdvisorStatus("not_prof"); setAdvisorName(""); return; }
      setAdvisorStatus("ok");
      setAdvisorName(acc.name);
      setData(d => ({ ...d, advisorAccountId: acc.id, advisorName: acc.name, advisorUsername: advisorId.trim() }));
      // 교수의 기존 과목 폴더 목록 조회
      const folders = await sbGetProfFolders(acc.id);
      setAdvisorFolders(folders);
      // 과목명 입력이 있으면 해당 이름의 폴더 자동 매칭 or 생성 예약
      if (courseName.trim()) {
        const matched = folders.find(f => f.name === courseName.trim());
        if (matched) {
          setSelectedFolderId(matched.id);
          setData(d => ({ ...d, profFolderId: matched.id, profFolderCreate: false }));
        } else {
          // 없으면 생성 예약 (프로젝트 생성 완료 시 자동 생성)
          setSelectedFolderId("__new__");
          setData(d => ({ ...d, profFolderId: null, profFolderCreate: true, profFolderName: courseName.trim(), profAdvisorId: acc.id }));
        }
      }
    } catch { setAdvisorStatus("err"); }
    finally { setAdvisorChecking(false); }
  };

  const selectFolder = (fId) => {
    setSelectedFolderId(fId);
    setData(d => ({ ...d, profFolderId: fId }));
  };

  return (
    <div>
      <SH T={T} n={2} title={`안녕하세요, ${loginName}님! 👋`} sub="프로젝트 기본 정보를 설정해주세요." />

      {/* 프로젝트 이름 */}
      <label style={{ display:"block", color:T.textSub, fontSize:12, marginBottom:6, fontWeight:600 }}>프로젝트 이름</label>
      <Inp T={T} value={projectName}
        onChange={e => setProjectName(e.target.value)}
        onBlur={e => syncName(e.target.value)}
        onCompositionEnd={e => { setProjectName(e.target.value); syncName(e.target.value); }}
        placeholder="예: 스마트 환경 모니터링 시스템" style={{ marginBottom: 18 }} />

      {/* 날짜 */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14, marginBottom:24 }}>
        {[["시작일","startDate",startDate,setStartDate],["마감일","endDate",endDate,setEndDate]].map(([label,key,val,setter]) => (
          <div key={key}>
            <label style={{ display:"block", color:T.textSub, fontSize:12, marginBottom:6, fontWeight:600 }}>{label}</label>
            <Inp T={T} type="date" value={val} onChange={e => { setter(e.target.value); syncDate(key, e.target.value); }} />
          </div>
        ))}
      </div>

      {/* ── 과목명 & 지도교수 섹션 ── */}
      <div style={{ border:`1.5px solid ${T.border2}`, borderRadius:14, overflow:"hidden", marginBottom:20 }}>
        {/* 섹션 헤더 */}
        <div style={{ background:`${T.accent}10`, borderBottom:`1px solid ${T.border}`, padding:"12px 16px", display:"flex", alignItems:"center", gap:8 }}>
          <span style={{ fontSize:18 }}>📚</span>
          <div>
            <p style={{ color:T.accent, fontSize:13, fontWeight:800, marginBottom:1 }}>과목명 & 지도교수 연동</p>
            <p style={{ color:T.textMuted, fontSize:11 }}>과목명을 입력하고 지도교수를 지정하면 교수님 화면에 자동으로 분류됩니다.</p>
          </div>
        </div>

        <div style={{ padding:"16px" }}>
          {/* 과목명 입력 */}
          <label style={{ display:"block", fontSize:12, fontWeight:700, color:T.text, marginBottom:6 }}>
            과목명
            <span style={{ marginLeft:8, fontSize:11, fontWeight:400, color:T.danger }}>* 띄어쓰기 포함 정확히 입력하세요</span>
          </label>
          <Inp T={T} value={courseName}
            onChange={e => syncCourseName(e.target.value)}
            placeholder="예: 소프트웨어공학및설계"
            style={{ marginBottom: courseName.trim() ? 6 : 14,
              borderColor: courseName.trim() ? T.success : T.border2,
              background: courseName.trim() ? `${T.success}05` : undefined }} />
          {courseName.trim() && (
            <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:14 }}>
              <span style={{ fontSize:12 }}>✅</span>
              <p style={{ color:T.success, fontSize:11, fontWeight:600 }}>
                "{courseName.trim()}" 으로 분류됩니다.
                <span style={{ color:T.textMuted, fontWeight:400 }}> · 입력한 이름과 교수님 폴더 이름이 일치해야 합니다.</span>
              </p>
            </div>
          )}

          {/* 구분선 */}
          <div style={{ height:1, background:T.border, margin:"4px 0 16px" }} />

          {/* 지도교수 입력 */}
          <label style={{ display:"block", fontSize:12, fontWeight:700, color:T.text, marginBottom:6 }}>
            지도교수
            <span style={{ marginLeft:8, fontSize:11, fontWeight:400, color:T.textMuted }}>(선택)</span>
          </label>
          <div style={{ display:"flex", gap:8, marginBottom:8 }}>
            <Inp T={T} value={advisorId}
              onChange={e => { setAdvisorId(e.target.value); setAdvisorStatus(null); setData(d => ({ ...d, advisorUsername: e.target.value.trim() })); }}
              onKeyDown={e => e.key==="Enter" && checkAdvisor()}
              placeholder="교수님의 Workend 아이디"
              style={{ flex:1, marginBottom:0,
                borderColor: advisorStatus==="ok" ? T.success : advisorStatus==="err"||advisorStatus==="not_prof" ? T.danger : T.border2 }} />
            <button onClick={checkAdvisor} disabled={advisorChecking||!advisorId.trim()}
              style={{ padding:"10px 16px", background:advisorStatus==="ok"?T.success:T.accent, border:"none", borderRadius:9, color:"#fff", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit", whiteSpace:"nowrap", flexShrink:0, opacity:(!advisorId.trim()||advisorChecking)?0.5:1 }}>
              {advisorChecking?"확인 중…":advisorStatus==="ok"?"✓ 확인됨":"확인"}
            </button>
          </div>

          {/* 상태 메시지 */}
          {advisorStatus==="err" && <p style={{ color:T.danger, fontSize:11, marginBottom:8 }}>⚠ 존재하지 않는 아이디입니다.</p>}
          {advisorStatus==="not_prof" && <p style={{ color:T.danger, fontSize:11, marginBottom:8 }}>⚠ 교수 계정이 아닙니다. 교수님께 Workend 교수 계정 가입을 요청해주세요.</p>}
          {!advisorStatus && <p style={{ color:T.textMuted, fontSize:11, marginBottom:8 }}>교수님 아이디를 입력하면 진행 상황을 직접 확인할 수 있습니다.</p>}

          {/* ── 확인 후: 자동 폴더 배정 예고 카드 ── */}
          {advisorStatus==="ok" && (
            <div style={{ marginTop:10, borderRadius:12, overflow:"hidden", border:`1.5px solid ${courseName.trim()?T.success:T.border2}` }}>
              {/* 카드 헤더 */}
              <div style={{ background: courseName.trim()?`${T.success}12`:`${T.accent}08`, padding:"10px 14px", display:"flex", alignItems:"center", gap:8, borderBottom:`1px solid ${courseName.trim()?T.success+"33":T.border}` }}>
                <span style={{ fontSize:16 }}>{courseName.trim()?"📁":"👨‍🏫"}</span>
                <p style={{ fontSize:12, fontWeight:800, color:courseName.trim()?T.success:T.accent }}>
                  {courseName.trim()
                    ? selectedFolderId && selectedFolderId!=="__new__"
                      ? "기존 폴더에 자동 배정됩니다"
                      : "새 폴더가 자동 생성됩니다"
                    : `${advisorName} 교수님이 지정되었습니다`}
                </p>
              </div>
              {/* 카드 바디 */}
              <div style={{ padding:"12px 14px", background:T.surface }}>
                {courseName.trim() ? (
                  <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                      {/* 학생(이 프로젝트) → 폴더 */}
                      <div style={{ flex:1, padding:"8px 12px", background:`${T.accent}08`, borderRadius:8, border:`1px solid ${T.accent}20` }}>
                        <p style={{ fontSize:10, color:T.textMuted, marginBottom:2 }}>이 프로젝트</p>
                        <p style={{ fontSize:12, fontWeight:700, color:T.text }}>{projectName || "(프로젝트명)"}</p>
                      </div>
                      <div style={{ display:"flex", flexDirection:"column", alignItems:"center", color:T.success, fontSize:16 }}>→</div>
                      <div style={{ flex:1, padding:"8px 12px", background:`${T.success}08`, borderRadius:8, border:`1.5px solid ${T.success}40` }}>
                        <p style={{ fontSize:10, color:T.textMuted, marginBottom:2 }}>
                          {selectedFolderId && selectedFolderId!=="__new__" ? "📁 기존 폴더" : "📁 새 폴더 생성"}
                        </p>
                        <p style={{ fontSize:12, fontWeight:800, color:T.success }}>{courseName.trim()}</p>
                      </div>
                    </div>
                    <p style={{ fontSize:11, color:T.textMuted, textAlign:"center" }}>
                      {advisorName} 교수님 화면의 <strong style={{ color:T.text }}>"{courseName.trim()}"</strong> 폴더에 자동으로 배정됩니다.
                    </p>
                  </div>
                ) : (
                  <div>
                    <p style={{ fontSize:12, color:T.text, marginBottom:6 }}>✅ <strong>{advisorName}</strong> 교수님이 지도교수로 지정됩니다.</p>
                    <p style={{ fontSize:11, color:T.textMuted }}>위에서 과목명을 입력하면 교수님 화면에서 자동으로 분류됩니다.</p>
                    {/* 기존 폴더 목록 (과목명 없을 때) */}
                    {advisorFolders.length > 0 && (
                      <div style={{ marginTop:10 }}>
                        <p style={{ fontSize:11, color:T.textSub, fontWeight:600, marginBottom:6 }}>또는 기존 폴더를 직접 선택:</p>
                        <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                          <button onClick={()=>selectFolder(null)}
                            style={{ padding:"5px 11px", borderRadius:7, border:`1.5px solid ${!selectedFolderId?T.accent:T.border2}`, background:!selectedFolderId?`${T.accent}15`:"transparent", color:!selectedFolderId?T.accent:T.textSub, fontSize:11, fontWeight:!selectedFolderId?700:400, cursor:"pointer", fontFamily:"inherit" }}>
                            미분류
                          </button>
                          {advisorFolders.map(f=>(
                            <button key={f.id} onClick={()=>selectFolder(f.id)}
                              style={{ padding:"5px 11px", borderRadius:7, border:`1.5px solid ${selectedFolderId===f.id?T.accent:T.border2}`, background:selectedFolderId===f.id?`${T.accent}15`:"transparent", color:selectedFolderId===f.id?T.accent:T.text, fontSize:11, cursor:"pointer", fontFamily:"inherit" }}>
                              📁 {f.name} {selectedFolderId===f.id&&"✓"}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 안내 박스 */}
      <div style={{ padding:"12px 14px", background:`${T.accent}08`, border:`1px solid ${T.accent}25`, borderRadius:10 }}>
        <p style={{ color:T.accent, fontSize:12, fontWeight:700, marginBottom:4 }}>💡 안내</p>
        <ul style={{ color:T.textSub, fontSize:11, lineHeight:1.8, paddingLeft:16, margin:0 }}>
          <li>시작일·마감일은 기본값으로 설정되어 있어요. 필요하면 직접 수정하세요.</li>
          <li>모든 항목은 프로젝트 생성 후 <strong>설정 탭</strong>에서 언제든 수정 가능합니다.</li>
          <li>과목명은 교수님과 미리 확인 후 <strong>정확히</strong> 입력하세요.</li>
        </ul>
      </div>
    </div>
  );
}

function OStep2({ T, data, setData, loginName }) {
  const [inp, setInp] = useState("");
  const members = data.members || [];
  const myName = loginName;
  useEffect(() => {
    setData(d => {
      const cur = d.members || [];
      if (cur.some(m => m.name === myName)) return d;
      return { ...d, members: [{ id: "self", name: myName }, ...cur] };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const add = () => {
    const name = inp.trim(); if (!name) return;
    if (name === myName && members.some(m => m.id === "self")) { setInp(""); return; }
    setData(d => ({ ...d, members: [...(d.members || []), { id: uid(), name }] }));
    setInp("");
  };
  const remove = id => setData(d => ({ ...d, members: (d.members || []).filter(m => m.id !== id) }));

  return (
    <div>
      <SH T={T} n={1} title="팀원을 추가하세요 👥" sub="이름, 학번, 아이디로 검색하거나 이름을 직접 입력하세요. 나는 자동으로 포함됩니다." />
      <MemberSearchInput T={T} members={members} onAdd={m => {
        if (members.some(x => x.name === m.name && x.id === m.id)) return;
        setData(d => ({ ...d, members: [...(d.members || [{ id: "self", name: myName }]), m] }));
      }} myName={myName} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {members.map(m => {
          const isSelf = m.name === myName;
          return (
            <span key={m.id} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px 4px 5px", background: isSelf ? `${T.accent}25` : `${T.accent}15`, border: `1px solid ${isSelf ? T.accent : T.accent + "44"}`, borderRadius: 100, color: T.accent, fontSize: 12 }}>
              <span style={{ width: 20, height: 20, borderRadius: "50%", background: isSelf ? T.accent : T.accentSub, display: "inline-flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 10, fontWeight: 700, flexShrink: 0 }}>{m.name[0]}</span>
              {m.name}
              {isSelf ? <span style={{ fontSize: 9, color: T.accent, fontWeight: 700, marginLeft: 2 }}>나</span>
                : <button onClick={() => remove(m.id)} style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", padding: 0, lineHeight: 1 }}>×</button>}
            </span>
          );
        })}
      </div>
    </div>
  );
}

// ─── MEMBER SEARCH INPUT (학번/이름/아이디 검색) ──────────────────
function MemberSearchInput({ T, members, onAdd, myName }) {
  const [inp, setInp]           = useState("");
  const [results, setResults]   = useState([]);
  const [searching, setSearching] = useState(false);
  const [showDrop, setShowDrop] = useState(false);
  const timerRef                = useRef(null);

  const search = async (q) => {
    if (!q.trim()) { setResults([]); setShowDrop(false); return; }
    setSearching(true);
    try {
      const found = await sbSearchAccounts(q);
      setResults(found);
      setShowDrop(true);
    } catch { setResults([]); }
    finally { setSearching(false); }
  };

  const onChange = (v) => {
    setInp(v);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => search(v), 280);
  };

  const addByName = () => {
    if (!inp.trim()) return;
    // 검색 결과 없으면 미가입자 — 추가 불가
    alert(`"${inp.trim()}"은 Workend에 가입된 회원이 아닙니다.\n팀원에게 먼저 가입을 요청하세요.`);
  };

  const addFromResult = (acc) => {
    onAdd({ id: acc.id, name: acc.name, username: acc.username, studentId: acc.student_id });
    setInp(""); setResults([]); setShowDrop(false);
  };

  return (
    <div style={{ position:"relative", marginBottom:16 }}>
      <div style={{ display:"flex", gap:8 }}>
        <div style={{ flex:1, position:"relative" }}>
          <input value={inp} onChange={e=>onChange(e.target.value)}
            onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing){if(results.length>0)addFromResult(results[0]);else addByName();}}}
            onBlur={()=>setTimeout(()=>setShowDrop(false),180)}
            onFocus={()=>inp.trim()&&results.length>0&&setShowDrop(true)}
            aria-label="팀원 검색 (이름, 학번, 아이디)" autoComplete="off" placeholder="이름, 학번, 아이디로 검색하거나 이름 직접 입력"
            style={{ width:"100%", padding:"10px 14px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8, color:T.text, fontSize:13, outline:"none", fontFamily:"inherit", boxSizing:"border-box" }} />
          {searching && (
            <div style={{ position:"absolute", right:12, top:"50%", transform:"translateY(-50%)", width:14, height:14, border:`2px solid ${T.accent}`, borderTopColor:"transparent", borderRadius:"50%", animation:"spin 0.7s linear infinite" }} />
          )}
          {/* 검색 드롭다운 */}
          {showDrop && results.length > 0 && (
            <div role="listbox" aria-label="팀원 검색 결과" style={{ position:"absolute", top:"calc(100% + 4px)", left:0, right:0, background:T.surface, border:`1px solid ${T.border}`, borderRadius:10, boxShadow:"0 8px 24px rgba(0,0,0,.12)", zIndex:200, overflow:"hidden" }}>
              {results.map(acc => {
                const already = members.some(m => m.id===acc.id || m.name===acc.name);
                const isSelf  = acc.name === myName;
                return (
                  <div key={acc.id} role="option" aria-selected={already} aria-disabled={already||isSelf} onClick={()=>!already&&!isSelf&&addFromResult(acc)}
                    style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 14px", cursor:already||isSelf?"default":"pointer", opacity:already||isSelf?0.45:1,
                      background:"transparent" }}
                    onMouseEnter={e=>!already&&!isSelf&&(e.currentTarget.style.background=T.surfaceHover)}
                    onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                    <div style={{ width:30, height:30, borderRadius:"50%", background:`hsl(${(acc.name.charCodeAt(0)*37)%360},55%,52%)`, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", fontSize:13, fontWeight:700, flexShrink:0 }}>{acc.name[0]}</div>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ display:"flex", alignItems:"center", gap:6, flexWrap:"wrap" }}>
                        <span style={{ color:T.text, fontSize:13, fontWeight:600 }}>{acc.name}</span>
                        {acc.student_id && <span style={{ fontSize:10, color:T.textMuted, background:T.surfaceHover, padding:"1px 6px", borderRadius:100 }}>학번: {acc.student_id}</span>}
                        {acc.account_type==="professor" && <span style={{ fontSize:10, color:T.accent, background:`${T.accent}12`, padding:"1px 6px", borderRadius:100 }}>교수</span>}
                      </div>
                      {/* 학교·학과 */}
                      {(acc.school || acc.department) && (
                        <div style={{ ...SS.t10, color:T.textSub, marginTop:1 }}>
                          {[acc.school, acc.department].filter(Boolean).join(" · ")}
                        </div>
                      )}
                      {/* 이메일 — 있을 때만, @ 없이 표시 */}
                      {acc.email && (
                        <div style={{ ...SS.t10, color:T.textMuted }}>✉ {acc.email.replace(/^@/, "")}</div>
                      )}
                    </div>
                    {already && <span style={{ ...SS.t10, color:T.textMuted }}>이미 추가됨</span>}
                    {isSelf  && <span style={{ fontSize:10, color:T.accent }}>나</span>}
                  </div>
                );
              })}
            </div>
          )}
          {showDrop && results.length === 0 && inp.trim() && !searching && (
            <div style={{ position:"absolute", top:"calc(100% + 4px)", left:0, right:0, background:T.surface, border:`1px solid ${T.border}`, borderRadius:10, padding:"12px 14px", zIndex:200 }}>
              <p style={{ color:T.textMuted, fontSize:12, marginBottom:6 }}>검색 결과 없음 — 이름으로 직접 추가할 수 있습니다.</p>
              <button onClick={addByName} style={{ padding:"6px 14px", background:`${T.accent}15`, border:`1px solid ${T.accent}33`, borderRadius:7, color:T.accent, fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
                "{inp}" 이름으로 추가
              </button>
            </div>
          )}
        </div>
        <button onClick={()=>{if(results.length>0)addFromResult(results[0]);else if(inp.trim())addByName();}}
          style={{ padding:"10px 16px", background:T.accent, border:"none", borderRadius:8, color:"#fff", fontSize:13, cursor:"pointer", fontWeight:700, fontFamily:"inherit", whiteSpace:"nowrap", flexShrink:0 }}>
          추가
        </button>
      </div>
    </div>
  );
}

function OStep3({ T, data, setData }) {
  const [ideaInp,       setIdeaInp]       = useState("");
  const [aiLoading,     setAiLoading]     = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState([]);
  const [memo,          setMemo]          = useState(data.stepMemo || "");
  const [votes,         setVotes]         = useState(data.ideaVotes || {});
  const isComposing = useRef(false);
  const ideas = data.ideas || [];

  const saveMemo  = (v) => { setMemo(v);  setData(d=>({...d, stepMemo:v})); };
  const saveVotes = (v) => { setVotes(v); setData(d=>({...d, ideaVotes:v})); };
  const vote   = (key) => saveVotes({...votes, [key]:(votes[key]||0)+1});
  const unvote = (key) => { const n={...votes}; if(n[key]>0) n[key]--; saveVotes(n); };

  const addIdea = () => {
    if (!ideaInp.trim() || isComposing.current) return;
    setData(d=>({...d, ideas:[...(d.ideas||[]),{id:uid(),text:ideaInp.trim()}]}));
    setIdeaInp("");
  };

  const washIdeas = async () => {
    if (ideas.length === 0) return;
    setAiLoading(true); setAiSuggestions([]);
    const nameCtx = data.projectName ? `프로젝트 이름: "${data.projectName}"\n` : "";
    const memoCtx = memo.trim() ? `\n[교수님 지침 / 방향성]\n${memo.trim()}\n` : "";
    try {
      const { text } = await callClaude({
        prompt: `다음 아이디어들을 바탕으로 프로젝트 대주제 후보 3개를 추천해줘.\n서로 방향이 다른 후보를 제안해줘 (넓은 주제 / 좁은 주제 / 융합 주제). 각 후보는 한 문장.\n반드시 JSON만 출력: {"suggestions":["후보1","후보2","후보3"]}\n\n${nameCtx}${memoCtx}아이디어 목록:\n${ideas.map(i=>i.text).join("\n")}`,
        maxTokens: 1000,
      });
      const parsed = JSON.parse(text.replace(/```json|```/g,"").trim());
      setAiSuggestions(parsed.suggestions || []);
    } catch { setAiSuggestions(["AI 추천 실패 — 직접 입력해주세요"]); }
    finally { setAiLoading(false); }
  };

  const resetAll = () => {
    setAiSuggestions([]);
    setData(d=>({...d, ideas:[], topic:"", ideaVotes:{}}));
    setVotes({});
  };

  const VoteBadge = ({ vkey }) => {
    const cnt = votes[vkey] || 0;
    return (
      <div style={{ display:"flex", alignItems:"center", gap:3, flexShrink:0 }}>
        <button onClick={e=>{ e.stopPropagation(); vote(vkey); }}
          style={{ padding:"2px 8px", background:`${T.success}15`, border:`1px solid ${T.success}44`, borderRadius:100, color:T.success, fontSize:10, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
          👍
        </button>
        {cnt > 0 && (
          <>
            <span style={{ fontSize:11, fontWeight:700, color:T.success, minWidth:14, textAlign:"center" }}>{cnt}</span>
            <button onClick={e=>{ e.stopPropagation(); unvote(vkey); }}
              style={{ padding:"2px 6px", background:"transparent", border:`1px solid ${T.border2}`, borderRadius:100, color:T.textMuted, fontSize:9, cursor:"pointer", fontFamily:"inherit" }}>−</button>
          </>
        )}
      </div>
    );
  };

  return (
    <div>
      <SH T={T} n={3} title="대주제를 설정하세요 💡"
        sub="아이디어를 입력하고 👍 투표로 방향을 좁혀보세요. 교수님 지침도 함께 입력하면 AI가 더 정확한 주제를 추천합니다." />

      {/* 교수님 지침 / 메모 */}
      <div style={{ background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:12, padding:"14px 16px", marginBottom:16 }}>
        <p style={{ color:T.text, fontSize:12, fontWeight:700, marginBottom:8 }}>
          📋 교수님 지침 / 프로젝트 방향성
          <span style={{ color:T.textMuted, fontWeight:400, marginLeft:6 }}>(선택 — AI 추천에 반영됩니다)</span>
        </p>
        <textarea value={memo} onChange={e=>saveMemo(e.target.value)}
          placeholder={`교수님이 제시한 조건, 방향성, 제약 사항 등을 입력하세요.\n예: "소비자 행동 분석을 주제로 하되, 실제 데이터를 활용할 것"`}
          rows={3}
          style={{ width:"100%", padding:"10px 12px", background:T.surface, border:`1px solid ${T.border2}`, borderRadius:8, color:T.text, fontSize:12, outline:"none", resize:"vertical", fontFamily:"inherit", boxSizing:"border-box" }} />
        {memo.trim() && <p style={{ color:T.success, fontSize:10, marginTop:5 }}>✅ AI 주제 추천 시 이 내용이 반영됩니다.</p>}
      </div>

      {/* 아이디어 브레인스토밍 */}
      <div style={{ background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:12, padding:"14px 16px", marginBottom:20 }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:10 }}>
          <p style={{ color:T.text, fontSize:12, fontWeight:700 }}>💭 아이디어 브레인스토밍</p>
          {(ideas.length>0||aiSuggestions.length>0) && (
            <button onClick={resetAll} style={{ padding:"3px 10px", background:`${T.danger}12`, border:`1px solid ${T.danger}33`, borderRadius:6, color:T.danger, fontSize:10, cursor:"pointer", fontFamily:"inherit", fontWeight:600 }}>
              🔄 전체 초기화
            </button>
          )}
        </div>
        <div style={{ display:"flex", gap:8, marginBottom:8 }}>
          <input value={ideaInp} onChange={e=>setIdeaInp(e.target.value)}
            onCompositionStart={()=>isComposing.current=true}
            onCompositionEnd={()=>{ isComposing.current=false; }}
            onKeyDown={e=>{ if(e.key==="Enter"&&!isComposing.current) addIdea(); }}
            placeholder="키워드나 아이디어 입력 (예: 소비자 행동 분석, SWOT 분석)"
            style={{ flex:1, padding:"10px 13px", background:T.surface, border:`1px solid ${T.border2}`, borderRadius:8, color:T.text, fontSize:13, outline:"none", fontFamily:"inherit" }} />
          <button onClick={addIdea} style={{ padding:"10px 16px", background:T.accent, border:"none", borderRadius:8, color:"#fff", fontSize:13, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>추가</button>
        </div>
        <p style={{ color:T.textMuted, fontSize:10, marginBottom:10 }}>💡 클릭하면 대주제로 선택됩니다. 👍 버튼으로 마음에 드는 아이디어에 투표하세요. 득표 많은 순으로 정렬됩니다.</p>

        {ideas.length === 0 ? (
          <p style={{ color:T.textMuted, fontSize:12, textAlign:"center", padding:"12px 0" }}>아이디어를 입력해보세요</p>
        ) : (
          <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
            {[...ideas].sort((a,b)=>(votes[b.id]||0)-(votes[a.id]||0)).map(idea=>{
              const sel = data.topic === idea.text;
              return (
                <div key={idea.id} onClick={()=>setData(d=>({...d,topic:idea.text}))}
                  style={{ display:"flex", alignItems:"center", gap:8, padding:"10px 13px", background:sel?`${T.accent}12`:T.surface, border:`1px solid ${sel?T.accent:T.border2}`, borderRadius:10, cursor:"pointer", transition:"all .15s" }}>
                  <span style={{ fontSize:15, flexShrink:0 }}>💡</span>
                  <span style={{ flex:1, color:sel?T.accent:T.text, fontSize:13, fontWeight:sel?700:400 }}>{idea.text}</span>
                  {sel && <span style={{ color:T.accent, fontSize:10, fontWeight:700, flexShrink:0 }}>✓ 선택</span>}
                  <VoteBadge vkey={idea.id} />
                  <button onClick={e=>{ e.stopPropagation();
                    const rem=ideas.filter(x=>x.id!==idea.id);
                    if(rem.length===0) setAiSuggestions([]);
                    setData(d=>({...d,ideas:rem,topic:data.topic===idea.text?"":data.topic}));
                  }} style={{ background:"none", border:"none", color:T.textMuted, cursor:"pointer", padding:2, fontSize:14 }}
                    onMouseEnter={e=>e.currentTarget.style.color=T.danger}
                    onMouseLeave={e=>e.currentTarget.style.color=T.textMuted}>×</button>
                </div>
              );
            })}
          </div>
        )}

        {ideas.length >= 1 && (
          <div style={{ marginTop:14 }}>
            <button onClick={washIdeas} disabled={aiLoading}
              style={{ width:"100%", padding:"10px 0", background:aiLoading?T.border2:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:9, color:aiLoading?T.textMuted:"#fff", fontSize:13, fontWeight:700, cursor:aiLoading?"default":"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", justifyContent:"center", gap:7 }}>
              {aiLoading ? "🤖 AI 분석 중..." : `✨ AI로 주제 정제하기${memo.trim()?" (지침 반영)":""}`}
            </button>
            {aiSuggestions.length > 0 && (
              <div style={{ marginTop:12 }}>
                <p style={{ color:T.textSub, fontSize:11, fontWeight:700, marginBottom:4 }}>🤖 AI 추천 주제</p>
                <p style={{ color:T.textMuted, fontSize:10, marginBottom:8 }}>넓은 주제 / 좁은 주제 / 융합 주제 방향으로 추천됩니다</p>
                <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
                  {aiSuggestions.map((s,i)=>(
                    <div key={i} onClick={()=>setData(d=>({...d,topic:s}))}
                      style={{ padding:"10px 14px", background:data.topic===s?`${T.accent}15`:T.surface, border:`1px solid ${data.topic===s?T.accent:T.border2}`, borderRadius:9, cursor:"pointer", display:"flex", alignItems:"center", gap:8, transition:"all .15s" }}>
                      <span style={{ fontSize:14 }}>🎯</span>
                      <span style={{ color:data.topic===s?T.accent:T.text, fontSize:13, fontWeight:data.topic===s?700:400, flex:1 }}>{s}</span>
                      {data.topic===s && <span style={{ color:T.accent, fontSize:11, fontWeight:700 }}>✓ 선택됨</span>}
                      <VoteBadge vkey={`ai_${i}`} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <label style={{ display:"block", color:T.textSub, fontSize:12, marginBottom:6, fontWeight:600 }}>
        최종 대주제 {data.topic && <span style={{ color:T.accent }}>✓</span>}
      </label>
      <input value={data.topic||""} onChange={e=>setData(d=>({...d,topic:e.target.value}))}
        placeholder="아이디어를 클릭하거나 직접 입력하세요"
        style={{ width:"100%", padding:"12px 14px", background:T.surfaceHover, border:`1px solid ${data.topic?T.accent:T.border2}`, borderRadius:10, color:T.text, fontSize:14, fontWeight:data.topic?700:400, outline:"none", boxSizing:"border-box", fontFamily:"inherit" }} />
    </div>
  );
}
// ─── OSTEP4: DAG 플로우차트 에디터 ───────────────────────────────
// 데이터 구조 (data.flowGraph):
//   nodes: [{ id, procId, x, y }]   — 캔버스 위 노드 위치
//   edges: [{ id, from, to }]        — 방향 연결선
// data.procedures: [{ id, name, icon, color, customTasks }] — 절차 정보
//
// 기능:
//  - 노드 드래그 이동 (ref 기반 — 매 frame 상태 업데이트 없이 부드러운 드래그)
//  - 노드 클릭 → 연결 시작 노드 선택 → 다른 노드 클릭 → 연결 완성
//  - 연결된 엣지 클릭 → 삭제
//  - 노드 클릭 → 작업 편집
//  - 초기화 버튼, 자동 레이아웃, 줌/패닝

function OStep4({ T, data, setData }) {
  const procs   = data.procedures || [];
  const members = data.members    || [];

  const graph = data.flowGraph || { nodes: [], edges: [] };

  const [taskInps,   setTaskInps]   = useState({});
  const [customInp,  setCustomInp]  = useState("");
  const [showCustom, setShowCustom] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState(null);
  const [connectFrom, setConnectFrom] = useState(null); // 클릭-클릭 연결: 시작 노드 id

  // 캔버스 상태
  const [pan,  setPan]  = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const svgRef     = useRef(null);
  const canvasRef  = useRef(null); // 캔버스 컨테이너 div — wheel 등록용
  // 드래그: ref로 임시 위치 관리 (setState 없이 DOM 직접 — 부드러운 드래그)
  const dragStateRef     = useRef(null);
  const isPanning        = useRef(null);
  const [dragPos, setDragPos] = useState({});

  const NODE_W = 120;
  const NODE_H = 50;

  // ── flowGraph setter
  const setGraph = (fn) => setData(d => ({ ...d, flowGraph: fn(d.flowGraph || { nodes: [], edges: [] }) }));

  // ── 절차 추가/제거
  const toggleTpl = (t) => {
    setData(d => {
      const curProcs = d.procedures || [];
      const fg = d.flowGraph || { nodes: [], edges: [] };
      const exists = curProcs.find(p => p.id === t.id);
      if (exists) {
        // 절차 제거: 해당 노드 + 연결 엣지 삭제
        const removedNodeIds = fg.nodes.filter(n => n.procId === t.id).map(n => n.id);
        return {
          ...d,
          procedures: curProcs.filter(p => p.id !== t.id),
          flowGraph: {
            nodes: fg.nodes.filter(n => n.procId !== t.id),
            edges: fg.edges.filter(e => !removedNodeIds.includes(e.from) && !removedNodeIds.includes(e.to)),
          },
        };
      } else {
        // 절차 추가: 오른쪽에 노드 배치 + 직전 노드와 엣지 자동 연결
        const nodeId = uid();
        const curNodes = fg.nodes || [];
        const x = curNodes.length === 0 ? 60 : Math.max(...curNodes.map(n => n.x)) + NODE_W + 40;
        // 마지막으로 추가된 노드(x가 가장 큰 노드)와 엣지 연결
        const lastNode = curNodes.length > 0
          ? curNodes.reduce((a, b) => a.x > b.x ? a : b)
          : null;
        const newEdge = lastNode ? [{ id: uid(), from: lastNode.id, to: nodeId }] : [];
        return {
          ...d,
          procedures: [...curProcs, { ...t, customTasks: [], parallelGroup: null }],
          flowGraph: {
            nodes: [...curNodes, { id: nodeId, procId: t.id, x, y: 100 }],
            edges: [...(fg.edges || []), ...newEdge],
          },
        };
      }
    });
  };

  const addCustomProc = () => {
    const name = customInp.trim(); if (!name) return;
    const newId = uid();
    const nodeId = uid();
    setData(d => {
      const curNodes = (d.flowGraph || { nodes: [] }).nodes || [];
      const x = curNodes.length === 0 ? 60 : Math.max(...curNodes.map(n => n.x)) + NODE_W + 40;
      // 마지막 노드와 자동 엣지 연결
      const lastNode = curNodes.length > 0
        ? curNodes.reduce((a, b) => a.x > b.x ? a : b)
        : null;
      const newEdge = lastNode ? [{ id: uid(), from: lastNode.id, to: nodeId }] : [];
      return {
        ...d,
        procedures: [...(d.procedures || []), { id: newId, name, icon: "📌", color: "#6366f1", isCustom: true, customTasks: [], parallelGroup: null }],
        flowGraph: {
          nodes: [...curNodes, { id: nodeId, procId: newId, x, y: 100 }],
          edges: [...((d.flowGraph || { edges: [] }).edges || []), ...newEdge],
        },
      };
    });
    setCustomInp(""); setShowCustom(false);
  };

  const removeProc = (procId) => {
    setData(d => {
      const fg = d.flowGraph || { nodes: [], edges: [] };
      const removedNodeIds = fg.nodes.filter(n => n.procId === procId).map(n => n.id);
      return {
        ...d,
        procedures: d.procedures.filter(p => p.id !== procId),
        flowGraph: {
          nodes: fg.nodes.filter(n => n.procId !== procId),
          edges: fg.edges.filter(e => !removedNodeIds.includes(e.from) && !removedNodeIds.includes(e.to)),
        },
      };
    });
    if (selectedNodeId && graph.nodes.find(n => n.id === selectedNodeId)?.procId === procId) setSelectedNodeId(null);
  };

  // ── 초기화
  const resetGraph = () => {
    setGraph(() => ({
      nodes: procs.map((p, i) => ({ id: uid(), procId: p.id, x: 60 + i * (NODE_W + 40), y: 100 })),
      edges: [],
    }));
    setSelectedNodeId(null); setSelectedEdgeId(null);
  };

  // ── 자동 레이아웃 (위상 정렬 기반 계층 배치 — 캔버스 정중앙 정렬)
  const autoLayout = () => {
    const nodes = graph.nodes;
    const edges = graph.edges;
    if (nodes.length === 0) return;

    const inDeg = Object.fromEntries(nodes.map(n => [n.id, 0]));
    edges.forEach(e => { if (inDeg[e.to] !== undefined) inDeg[e.to]++; });
    const adj = Object.fromEntries(nodes.map(n => [n.id, []]));
    edges.forEach(e => { if (adj[e.from]) adj[e.from].push(e.to); });

    const layers = {};
    const queue = nodes.filter(n => inDeg[n.id] === 0).map(n => n.id);
    const visited = new Set();
    queue.forEach(id => { layers[id] = 0; });
    let q = [...queue];
    while (q.length > 0) {
      const cur = q.shift();
      if (visited.has(cur)) continue;
      visited.add(cur);
      (adj[cur] || []).forEach(next => { layers[next] = Math.max(layers[next] || 0, (layers[cur] || 0) + 1); q.push(next); });
    }
    nodes.forEach(n => { if (layers[n.id] === undefined) layers[n.id] = 0; });

    const layerGroups = {};
    nodes.forEach(n => {
      const l = layers[n.id] || 0;
      if (!layerGroups[l]) layerGroups[l] = [];
      layerGroups[l].push(n.id);
    });

    const HGAP = NODE_W + 70;
    const VGAP = NODE_H + 36;
    const numLayers = Math.max(...Object.keys(layerGroups).map(Number)) + 1;
    const totalW = numLayers * HGAP - 70;
    const maxPerLayer = Math.max(...Object.values(layerGroups).map(g => g.length));
    const totalH = maxPerLayer * VGAP - 36;

    // 캔버스 중심에서 전체 그래프를 중앙 정렬
    const startX = (SVG_W - totalW) / 2;
    const startY = (SVG_H - totalH) / 2;

    const newNodes = nodes.map(n => {
      const layer = layers[n.id] || 0;
      const group = layerGroups[layer] || [n.id];
      const pos = group.indexOf(n.id);
      const layerH = group.length * VGAP - 36;
      return {
        ...n,
        x: startX + layer * HGAP,
        y: startY + (totalH - layerH) / 2 + pos * VGAP,
      };
    });

    setGraph(g => ({ ...g, nodes: newNodes }));
    // 정렬 후 zoom/pan 리셋
    setZoom(1); setPan({ x: 0, y: 0 });
  };

  // ── SVG 좌표 변환
  const toSVGCoords = (clientX, clientY) => {
    if (!svgRef.current) return { x: clientX, y: clientY };
    const rect = svgRef.current.getBoundingClientRect();
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top  - pan.y) / zoom,
    };
  };

  // ── 포트 위치 계산
  const getPortPos = (node, portType) => {
    // portType: "in" (왼쪽 중앙), "out" (오른쪽 중앙)
    // 추가 포트: "out-top" (오른쪽 위), "out-bot" (오른쪽 아래)
    const cx = node.x + NODE_W / 2;
    const cy = node.y + NODE_H / 2;
    if (portType === "in")      return { x: node.x,           y: cy };
    if (portType === "out")     return { x: node.x + NODE_W,  y: cy };
    if (portType === "out-top") return { x: node.x + NODE_W,  y: node.y + NODE_H * 0.25 };
    if (portType === "out-bot") return { x: node.x + NODE_W,  y: node.y + NODE_H * 0.75 };
    if (portType === "in-top")  return { x: node.x,           y: node.y + NODE_H * 0.25 };
    if (portType === "in-bot")  return { x: node.x,           y: node.y + NODE_H * 0.75 };
    return { x: cx, y: cy };
  };

  // ── 엣지 SVG 경로 (베지어 곡선)
  const edgePath = (x1, y1, x2, y2) => {
    const dx = Math.abs(x2 - x1) * 0.5 + 30;
    return `M${x1},${y1} C${x1+dx},${y1} ${x2-dx},${y2} ${x2},${y2}`;
  };

  // ── pointer 이벤트 처리
  const onSVGPointerDown = (e) => {
    if (e.target === svgRef.current || e.target.dataset.canvas === "1") {
      isPanning.current = { startX: e.clientX, startY: e.clientY, origPanX: pan.x, origPanY: pan.y };
      setSelectedNodeId(null); setSelectedEdgeId(null);
      setConnectFrom(null); // 연결 모드 취소
    }
  };

  const onSVGPointerMove = (e) => {
    if (isPanning.current) {
      const dx = e.clientX - isPanning.current.startX;
      const dy = e.clientY - isPanning.current.startY;
      setPan({ x: isPanning.current.origPanX + dx, y: isPanning.current.origPanY + dy });
      return;
    }
    if (dragStateRef.current) {
      const { nodeId, startX, startY, origX, origY } = dragStateRef.current;
      const svgStart = toSVGCoords(startX, startY);
      const svgCur   = toSVGCoords(e.clientX, e.clientY);
      const nx = origX + (svgCur.x - svgStart.x);
      const ny = origY + (svgCur.y - svgStart.y);
      // ref에 기록 + React state는 throttle (16ms)
      dragStateRef.current.curX = nx;
      dragStateRef.current.curY = ny;
      setDragPos(prev => ({ ...prev, [nodeId]: { x: nx, y: ny } }));
    }
  };

  const onSVGPointerUp = () => {
    if (isPanning.current) { isPanning.current = null; return; }
    if (dragStateRef.current) {
      const { nodeId, curX, curY } = dragStateRef.current;
      if (curX !== undefined) {
        // 드래그 완료 → graph에 저장 (1번만 setState)
        setGraph(g => ({ ...g, nodes: g.nodes.map(n => n.id === nodeId ? { ...n, x: curX, y: curY } : n) }));
      }
      dragStateRef.current = null;
      setDragPos({});
    }
  };

  const onWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom(z => Math.max(0.3, Math.min(2.5, z * delta)));
  };

  // non-passive wheel — canvasRef 컨테이너에 등록 (svgRef는 조건부 렌더링이라 null일 수 있음)
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const handler = (e) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? 0.9 : 1.1;
      setZoom(z => Math.max(0.3, Math.min(2.5, z * delta)));
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── 노드 클릭 — 드래그 시작 or 연결 처리
  const onNodePointerDown = (e, nodeId) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const node = graph.nodes.find(n => n.id === nodeId);
    if (!node) return;
    dragStateRef.current = { nodeId, startX: e.clientX, startY: e.clientY, origX: node.x, origY: node.y };
  };

  const onNodeClick = (e, nodeId) => {
    e.stopPropagation();
    // 드래그가 있었으면 클릭 무시
    if (dragStateRef.current && dragStateRef.current.curX !== undefined) return;

    if (connectFrom) {
      // 연결 완성
      if (connectFrom !== nodeId) {
        const exists = graph.edges.find(edge => edge.from === connectFrom && edge.to === nodeId);
        if (!exists) setGraph(g => ({ ...g, edges: [...g.edges, { id: uid(), from: connectFrom, to: nodeId }] }));
      }
      setConnectFrom(null);
    } else {
      setSelectedNodeId(nodeId); setSelectedEdgeId(null);
    }
  };

  // ── 엣지 클릭 → 삭제
  const deleteEdge = (edgeId) => {
    setGraph(g => ({ ...g, edges: g.edges.filter(e => e.id !== edgeId) }));
    setSelectedEdgeId(null);
  };

  // ── 작업 편집
  const addTask = (procId) => {
    const t = (taskInps[procId] || "").trim(); if (!t) return;
    setData(d => ({ ...d, procedures: d.procedures.map(p => p.id === procId ? { ...p, customTasks: [...(p.customTasks || []), { id: uid(), title: t, memberId: "", deadline: "" }] } : p) }));
    setTaskInps(i => ({ ...i, [procId]: "" }));
  };
  const removeTask = (procId, tid) => setData(d => ({ ...d, procedures: d.procedures.map(p => p.id === procId ? { ...p, customTasks: (p.customTasks || []).filter(t => t.id !== tid) } : p) }));

  const selectedNode = graph.nodes.find(n => n.id === selectedNodeId);
  const selectedProc = selectedNode ? procs.find(p => p.id === selectedNode.procId) : null;

  // ── SVG 뷰박스
  const SVG_W = 800;
  const SVG_H = 440;

  return (
    <div style={{ display:"flex", flexDirection:"column", height: "calc(100vh - 200px)", minHeight: 580 }}>
      <SH T={T} n={4} title="절차 흐름을 설계하세요 📋" sub="노드를 선택하고 포트(●)를 드래그해 연결선을 만드세요. 복잡한 분기·병렬 구조 모두 가능합니다." />

      {/* ── 상단 팔레트 고정 ── */}
      <div style={{ flexShrink: 0 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 5, marginBottom: 6 }}>
          {PROC_TEMPLATES.map(t => {
            const sel = procs.some(p => p.id === t.id);
            return (
              <div key={t.id} onClick={() => toggleTpl(t)}
                style={{ display:"flex", alignItems:"center", gap: 5, padding: "7px 9px", background: sel ? `${t.color}15` : T.surfaceHover, border: `2px solid ${sel ? t.color : T.border2}`, borderRadius: 8, cursor: "pointer", transition: "all .12s", boxShadow: sel ? `0 0 8px ${t.color}22` : "none", position: "relative" }}>
                <span style={{ fontSize: 12 }}>{t.icon}</span>
                <span style={{ color: sel ? t.color : T.textSub, fontSize: 10, fontWeight: sel ? 700 : 400, flex: 1 }}>{t.name}</span>
                {sel ? (
                  <button onClick={e => { e.stopPropagation(); toggleTpl(t); }}
                    style={{ width: 16, height: 16, borderRadius: "50%", background: T.danger, border: "none", color: "#fff", fontSize: 10, cursor: "pointer", display:"flex", alignItems:"center", justifyContent: "center", flexShrink: 0 }}>×</button>
                ) : null}
              </div>
            );
          })}
        </div>
        {/* 커스텀 단계 목록 표시 */}
        {procs.filter(p => p.isCustom).length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 6 }}>
            {procs.filter(p => p.isCustom).map(p => (
              <span key={p.id} style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "5px 8px", background: `${p.color}15`, border: `1px solid ${p.color}55`, borderRadius: 7, color: p.color, fontSize: 11, fontWeight: 600 }}>
                {p.icon} {p.name}
                <button onClick={() => removeProc(p.id)} style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", padding: 0, fontSize: 13, lineHeight: 1, opacity: 0.7 }}>×</button>
              </span>
            ))}
          </div>
        )}

        <div style={{ display: "flex", gap: 6, marginBottom: 7 }}>
          {showCustom ? (
            <>
              <input autoFocus value={customInp} onChange={e => setCustomInp(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") addCustomProc(); if (e.key === "Escape") { setShowCustom(false); setCustomInp(""); } }}
                placeholder="새 단계 이름 후 Enter"
                style={{ flex: 1, padding: "6px 10px", background: T.surfaceHover, border: `1px solid ${T.accent}`, borderRadius: 7, color: T.text, fontSize: 12, outline: "none", fontFamily: "inherit" }} />
              <button onClick={addCustomProc} style={{ padding: "6px 11px", background: T.accent, border: "none", borderRadius: 7, color: "#fff", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>추가</button>
              <button onClick={() => { setShowCustom(false); setCustomInp(""); }} style={{ padding: "6px 9px", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 7, color: T.textSub, fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>취소</button>
            </>
          ) : (
            <button onClick={() => setShowCustom(true)} style={{ padding: "6px 12px", background: T.surfaceHover, border: `1px dashed ${T.border2}`, borderRadius: 7, color: T.textMuted, fontSize: 11, cursor: "pointer", display:"flex", alignItems:"center", gap: 4, fontFamily: "inherit" }}>
              <SVG d={I.plus} size={10} /> 직접 추가
            </button>
          )}
          <div style={{ flex: 1 }} />
          {/* 툴바 버튼들 */}
          <button onClick={autoLayout} title="자동 정렬"
            style={{ padding: "6px 11px", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 7, color: T.textSub, fontSize: 11, cursor: "pointer", fontFamily: "inherit", display:"flex", alignItems:"center", gap: 4 }}>
            ⚡ 자동 정렬
          </button>
          <button onClick={() => setZoom(z => Math.min(2.5, z * 1.2))} style={{ width: 28, height: 28, background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 6, color: T.textSub, fontSize: 14, cursor: "pointer", display:"flex", alignItems:"center", justifyContent: "center" }}>+</button>
          <button onClick={() => setZoom(z => Math.max(0.3, z * 0.85))} style={{ width: 28, height: 28, background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 6, color: T.textSub, fontSize: 14, cursor: "pointer", display:"flex", alignItems:"center", justifyContent: "center" }}>−</button>
          <button onClick={() => {
            // ⊙ fitView: 노드 바운딩박스 계산 후 캔버스에 맞춤
            const nodes = graph.nodes;
            if (nodes.length === 0) { setZoom(1); setPan({ x: 40, y: 40 }); return; }
            const canvasEl = svgRef.current?.closest("div");
            const cW = canvasEl ? canvasEl.clientWidth : SVG_W;
            const cH = canvasEl ? canvasEl.clientHeight : SVG_H;
            const PADDING = 60;
            const minX = Math.min(...nodes.map(n => n.x));
            const minY = Math.min(...nodes.map(n => n.y));
            const maxX = Math.max(...nodes.map(n => n.x + NODE_W));
            const maxY = Math.max(...nodes.map(n => n.y + NODE_H));
            const contentW = maxX - minX || 1;
            const contentH = maxY - minY || 1;
            const scaleX = (cW - PADDING * 2) / contentW;
            const scaleY = (cH - PADDING * 2) / contentH;
            const newZoom = Math.min(Math.max(Math.min(scaleX, scaleY), 0.25), 1.5);
            const newPanX = (cW - contentW * newZoom) / 2 - minX * newZoom;
            const newPanY = (cH - contentH * newZoom) / 2 - minY * newZoom;
            setZoom(newZoom); setPan({ x: newPanX, y: newPanY });
          }} style={{ width: 28, height: 28, background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 6, color: T.textSub, fontSize: 11, cursor: "pointer", display:"flex", alignItems:"center", justifyContent: "center" }} title="전체 보기">⊙</button>
          <button onClick={resetGraph} title="초기화"
            style={{ padding: "6px 11px", background: `${T.danger}12`, border: `1px solid ${T.danger}44`, borderRadius: 7, color: T.danger, fontSize: 11, cursor: "pointer", fontFamily: "inherit", display:"flex", alignItems:"center", gap: 4 }}>
            🗑 초기화
          </button>
        </div>

        {/* 안내 */}
        <div style={{ padding: "5px 10px", background: connectFrom ? `${T.accent}12` : `${T.accent}08`, border: `1px solid ${connectFrom ? T.accent : T.accent+"18"}`, borderRadius: 7, marginBottom: 7 }}>
          {connectFrom ? (
            <p style={{ color: T.accent, fontSize: 9.5, fontWeight: 700 }}>
              🔗 연결 모드: 도착 노드를 클릭하세요 &nbsp;·&nbsp; <span style={{ cursor: "pointer", textDecoration: "underline" }} onClick={() => setConnectFrom(null)}>취소</span>
            </p>
          ) : (
            <p style={{ color: T.textSub, fontSize: 9.5 }}>
              <strong>노드 클릭</strong> 선택 → <strong>→ 버튼</strong> 연결 모드 → <strong>다른 노드 클릭</strong> 연결 완성 &nbsp;·&nbsp;
              <strong>연결선 클릭</strong> 삭제 &nbsp;·&nbsp;
              <strong>노드 드래그</strong> 이동 &nbsp;·&nbsp;
              <strong>빈 공간 드래그</strong> 패닝 &nbsp;·&nbsp;
              <strong>스크롤</strong> 줌
            </p>
          )}
        </div>
      </div>

      {/* ── 메인 영역: 캔버스 + 우측 패널 ── */}
      <div style={{ flex: 1, display: "flex", gap: 10, minHeight: 0 }}>

        {/* SVG 캔버스 */}
        <div ref={canvasRef} style={{ flex: 1, background: T.surfaceHover, borderRadius: 14, border: `1px solid ${T.border}`, overflow: "hidden", position: "relative", cursor: isPanning.current ? "grabbing" : "default" }}>
          {/* 격자 배경 */}
          <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
            <defs>
              <pattern id="grid" width={20*zoom} height={20*zoom} patternUnits="userSpaceOnUse" x={pan.x % (20*zoom)} y={pan.y % (20*zoom)}>
                <path d={`M ${20*zoom} 0 L 0 0 0 ${20*zoom}`} fill="none" stroke={T.border} strokeWidth="0.5" opacity="0.5" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#grid)" />
          </svg>

          {procs.length === 0 ? (
            <div style={{ position: "absolute", inset: 0, display:"flex", flexDirection:"column", alignItems: "center", justifyContent: "center" }}>
              <div style={{ fontSize: 32, marginBottom: 10 }}>📋</div>
              <p style={{ color: T.textMuted, fontSize: 13 }}>위에서 절차를 선택하면 노드가 추가됩니다</p>
            </div>
          ) : (
            <svg
              ref={svgRef}
              width="100%" height="100%"
              style={{ display: "block", touchAction: "none" }}
              onPointerDown={onSVGPointerDown}
              onPointerMove={onSVGPointerMove}
              onPointerUp={onSVGPointerUp}
              onPointerLeave={onSVGPointerUp}
            >
              <g transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>
                {/* 화살표 마커 */}
                <defs>
                  <marker id="arr" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                    <path d="M0,0 L0,6 L8,3 z" fill={T.textMuted} />
                  </marker>
                  <marker id="arr-sel" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                    <path d="M0,0 L0,6 L8,3 z" fill={T.danger} />
                  </marker>
                </defs>

                {/* 엣지 */}
                {graph.edges.map(edge => {
                  const fromNode = graph.nodes.find(n => n.id === edge.from);
                  const toNode   = graph.nodes.find(n => n.id === edge.to);
                  if (!fromNode || !toNode) return null;
                  // 드래그 중이면 임시 위치 사용
                  const fn = { ...fromNode, x: dragPos[fromNode.id]?.x ?? fromNode.x, y: dragPos[fromNode.id]?.y ?? fromNode.y };
                  const tn = { ...toNode,   x: dragPos[toNode.id]?.x   ?? toNode.x,   y: dragPos[toNode.id]?.y   ?? toNode.y };
                  const p1 = getPortPos(fn, "out");
                  const p2 = getPortPos(tn, "in");
                  const isSel = selectedEdgeId === edge.id;
                  return (
                    <g key={edge.id} onClick={e => { e.stopPropagation(); setSelectedEdgeId(isSel ? null : edge.id); setSelectedNodeId(null); }}>
                      {/* 투명한 넓은 히트영역 */}
                      <path d={edgePath(p1.x, p1.y, p2.x, p2.y)} fill="none" stroke="transparent" strokeWidth={14} style={{ cursor: "pointer" }} />
                      <path d={edgePath(p1.x, p1.y, p2.x, p2.y)} fill="none"
                        stroke={isSel ? T.danger : T.textMuted}
                        strokeWidth={isSel ? 2.5 : 1.8}
                        strokeDasharray={isSel ? "6,3" : "none"}
                        markerEnd={isSel ? "url(#arr-sel)" : "url(#arr)"}
                        style={{ cursor: "pointer" }}
                      />
                      {/* 선택됐을 때 삭제 버튼 */}
                      {isSel && (() => {
                        const mx = (p1.x + p2.x) / 2;
                        const my = (p1.y + p2.y) / 2;
                        return (
                          <g onClick={e => { e.stopPropagation(); deleteEdge(edge.id); }}>
                            <circle cx={mx} cy={my} r={9} fill={T.danger} style={{ cursor: "pointer" }} />
                            <text x={mx} y={my+1} textAnchor="middle" dominantBaseline="middle" fill="#fff" fontSize={11} style={{ cursor: "pointer", userSelect: "none" }}>✕</text>
                          </g>
                        );
                      })()}
                    </g>
                  );
                })}

                {/* 연결 모드 안내선 제거됨 — 클릭-클릭 방식으로 변경 */}

                {/* 노드 */}
                {graph.nodes.map(node => {
                  const proc = procs.find(p => p.id === node.procId);
                  if (!proc) return null;
                  const isSel  = selectedNodeId === node.id;
                  const isFrom = connectFrom === node.id; // 연결 시작 노드
                  const color  = proc.color || T.accent;
                  const taskCnt = (proc.customTasks || []).length;
                  // 드래그 중이면 임시 위치 사용
                  const nx = dragPos[node.id]?.x ?? node.x;
                  const ny = dragPos[node.id]?.y ?? node.y;

                  return (
                    <g key={node.id}
                      onPointerDown={e => onNodePointerDown(e, node.id)}
                      onClick={e => onNodeClick(e, node.id)}
                      style={{ cursor: connectFrom ? (connectFrom === node.id ? "not-allowed" : "crosshair") : "grab" }}>

                      {/* 연결 대기 중 글로우 */}
                      {isFrom && <rect x={nx-4} y={ny-4} width={NODE_W+8} height={NODE_H+8} rx={13} fill="none" stroke={T.accent} strokeWidth={2} strokeDasharray="6,3" opacity={0.8} />}

                      {/* 노드 바디 */}
                      <rect x={nx} y={ny} width={NODE_W} height={NODE_H} rx={9} ry={9}
                        fill={isFrom ? `${T.accent}25` : isSel ? `${color}18` : T.surface}
                        stroke={isFrom ? T.accent : isSel ? color : T.border2}
                        strokeWidth={isFrom ? 2.5 : isSel ? 2.5 : 1.5}
                        filter={isSel || isFrom ? `drop-shadow(0 0 6px ${isFrom ? T.accent : color}55)` : "none"}
                      />

                      {/* 아이콘 + 이름 */}
                      <text x={nx + 10} y={ny + NODE_H/2 - 5} fontSize={14} dominantBaseline="middle" style={{ userSelect: "none", pointerEvents: "none" }}>{proc.icon}</text>
                      <text x={nx + 30} y={ny + NODE_H/2 - 4} fontSize={11} fontWeight={700} fill={isFrom ? T.accent : isSel ? color : T.text} dominantBaseline="middle" style={{ userSelect: "none", pointerEvents: "none" }}>
                        {proc.name.length > 8 ? proc.name.slice(0, 8) + "…" : proc.name}
                      </text>
                      {taskCnt > 0 && (
                        <text x={nx + 30} y={ny + NODE_H/2 + 11} fontSize={8} fill={T.textMuted} style={{ userSelect: "none", pointerEvents: "none" }}>{taskCnt}개 작업</text>
                      )}

                      {/* 연결 버튼 (선택된 노드에 표시) — 클릭하면 연결 모드 시작 */}
                      {isSel && !isFrom && (
                        <g onClick={e => { e.stopPropagation(); setConnectFrom(node.id); setSelectedNodeId(null); }} style={{ cursor: "crosshair" }}>
                          <circle cx={nx + NODE_W} cy={ny + NODE_H/2} r={11} fill={T.accent} opacity={0.9} />
                          <text x={nx + NODE_W} y={ny + NODE_H/2 + 1} textAnchor="middle" dominantBaseline="middle" fill="#fff" fontSize={12} fontWeight={700} style={{ userSelect: "none", pointerEvents: "none" }}>→</text>
                        </g>
                      )}

                      {/* 노드 위 삭제 버튼 (선택됐을 때) */}
                      {isSel && (
                        <g onClick={e => { e.stopPropagation(); removeProc(proc.id); }} style={{ cursor: "pointer" }}>
                          <circle cx={nx + NODE_W - 1} cy={ny + 1} r={8} fill={T.danger} />
                          <text x={nx + NODE_W - 1} y={ny + 2} textAnchor="middle" dominantBaseline="middle" fill="#fff" fontSize={10} style={{ userSelect: "none" }}>✕</text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          )}

          {/* 줌 표시 */}
          <div style={{ position: "absolute", bottom: 8, right: 10, fontSize: 10, color: T.textMuted, background: T.surface, padding: "2px 7px", borderRadius: 5, border: `1px solid ${T.border}` }}>
            {Math.round(zoom * 100)}%
          </div>
        </div>

        {/* 우측 패널: 선택된 노드 작업 편집 */}
        {selectedProc ? (
          <div style={{ width: 220, flexShrink: 0, background: T.surface, border: `2px solid ${selectedProc.color || T.accent}`, borderRadius: 12, padding: "14px 14px", overflowY: "auto", display:"flex", flexDirection:"column", gap: 10 }}>
            <div style={{ display:"flex", alignItems:"center", gap: 7 }}>
              <span style={{ fontSize: 18 }}>{selectedProc.icon}</span>
              <span style={{ color: T.text, fontSize: 13, fontWeight: 700, flex: 1 }}>{selectedProc.name}</span>
              <button onClick={() => setSelectedNodeId(null)} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer" }}><SVG d={I.x} size={12} /></button>
            </div>
            {/* 색상 변경 */}
            <div>
              <p style={{ color: T.textMuted, fontSize: 10, fontWeight: 700, marginBottom: 6 }}>🎨 절차 색상</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 5 }}>
                {["#6366f1","#7c6af7","#a855f7","#ec4899","#ef4444","#f97316","#f59e0b","#10b981","#3b82f6","#06b6d4","#8b5cf6","#64748b"].map(c => (
                  <div key={c} onClick={() => setData(d => ({ ...d, procedures: d.procedures.map(p => p.id === selectedProc.id ? { ...p, color: c } : p) }))}
                    style={{ width: 20, height: 20, borderRadius: "50%", background: c, cursor: "pointer", border: `2px solid ${selectedProc.color === c ? "#fff" : "transparent"}`, outline: selectedProc.color === c ? `2px solid ${c}` : "none", transition: "all .12s" }} />
                ))}
              </div>
              <div style={{ display:"flex", alignItems:"center", gap: 6 }}>
                <span style={{ color: T.textMuted, fontSize: 9 }}>직접 입력</span>
                <input type="color" value={selectedProc.color || "#6366f1"}
                  onChange={e => setData(d => ({ ...d, procedures: d.procedures.map(p => p.id === selectedProc.id ? { ...p, color: e.target.value } : p) }))}
                  style={{ width: 28, height: 22, border: "none", borderRadius: 4, cursor: "pointer", padding: 0, background: "none" }} />
              </div>
            </div>
            <div style={{ width: "100%", height: 1, background: T.border }} />
            <p style={{ color: T.textMuted, fontSize: 10, fontWeight: 700 }}>📝 작업 목록</p>
            {(selectedProc.customTasks || []).map(task => (
              <div key={task.id} style={{ padding: "6px 8px", background: T.surfaceHover, borderRadius: 7, border: `1px solid ${T.border}` }}>
                <div style={{ display:"flex", alignItems:"center", gap: 5 }}>
                  <span style={{ color: T.text, fontSize: 11, flex: 1 }}>{task.title}</span>
                  <button onClick={() => removeTask(selectedProc.id, task.id)} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", padding: 1 }}
                    onMouseEnter={e => e.currentTarget.style.color = T.danger} onMouseLeave={e => e.currentTarget.style.color = T.textMuted}><SVG d={I.x} size={9} /></button>
                </div>
                {members.length > 0 && (
                  <select value={task.memberId || ""} onChange={e => { const m = members.find(x => x.id === e.target.value); setData(d => ({ ...d, procedures: d.procedures.map(p => p.id === selectedProc.id ? { ...p, customTasks: p.customTasks.map(t => t.id === task.id ? { ...t, memberId: e.target.value, memberName: m?.name || "" } : t) } : p) })); }}
                    style={{ marginTop: 4, width: "100%", padding: "3px 5px", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 5, color: T.textSub, fontSize: 10, outline: "none", fontFamily: "inherit" }}>
                    <option value="">담당자 미정</option>
                    {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                )}
                <input type="date" value={task.deadline || ""} onChange={e => setData(d => ({ ...d, procedures: d.procedures.map(p => p.id === selectedProc.id ? { ...p, customTasks: p.customTasks.map(t => t.id === task.id ? { ...t, deadline: e.target.value } : t) } : p) }))}
                  style={{ marginTop: 4, width: "100%", padding: "3px 5px", background: T.surfaceHover, border: `1px solid ${task.deadline ? T.accent : T.border2}`, borderRadius: 5, color: task.deadline ? T.accent : T.textSub, fontSize: 10, outline: "none", fontFamily: "inherit" }} />
              </div>
            ))}
            <div style={{ display: "flex", gap: 5 }}>
              <input value={taskInps[selectedProc.id] || ""} onChange={e => setTaskInps(i => ({ ...i, [selectedProc.id]: e.target.value }))} onKeyDown={e => e.key === "Enter" && addTask(selectedProc.id)} placeholder="작업 입력 후 Enter"
                style={{ flex: 1, padding: "6px 8px", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 7, color: T.text, fontSize: 11, outline: "none", fontFamily: "inherit" }} />
              <button onClick={() => addTask(selectedProc.id)} style={{ padding: "6px 10px", background: T.accent, border: "none", borderRadius: 7, color: "#fff", fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>+</button>
            </div>
            {/* 엣지 삭제 안내 */}
            {selectedEdgeId && (
              <div style={{ padding: "8px 10px", background: `${T.danger}10`, border: `1px solid ${T.danger}33`, borderRadius: 7 }}>
                <p style={{ color: T.danger, fontSize: 10, marginBottom: 6 }}>연결선이 선택됨</p>
                <button onClick={() => deleteEdge(selectedEdgeId)} style={{ width: "100%", padding: "5px 0", background: T.danger, border: "none", borderRadius: 6, color: "#fff", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>연결 삭제</button>
              </div>
            )}
          </div>
        ) : selectedEdgeId ? (
          <div style={{ width: 180, flexShrink: 0, background: T.surface, border: `2px solid ${T.danger}`, borderRadius: 12, padding: "14px 14px" }}>
            <p style={{ color: T.danger, fontSize: 12, fontWeight: 700, marginBottom: 10 }}>🔗 연결선 선택됨</p>
            <p style={{ color: T.textSub, fontSize: 11, marginBottom: 12 }}>이 연결을 삭제하시겠습니까?</p>
            <button onClick={() => deleteEdge(selectedEdgeId)} style={{ width: "100%", padding: "8px 0", background: T.danger, border: "none", borderRadius: 8, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>🗑 삭제</button>
          </div>
        ) : (
          <div style={{ width: 160, flexShrink: 0, background: T.surfaceHover, border: `1px dashed ${T.border2}`, borderRadius: 12, padding: "14px", display:"flex", flexDirection:"column", alignItems: "center", justifyContent: "center", gap: 8 }}>
            <span style={{ fontSize: 24, opacity: 0.4 }}>👆</span>
            <p style={{ color: T.textMuted, fontSize: 11, textAlign: "center", lineHeight: 1.5 }}>
              노드를 클릭하면 작업을 편집할 수 있어요
            </p>
            <div style={{ width: "100%", height: 1, background: T.border }} />
            <p style={{ color: T.textMuted, fontSize: 10, textAlign: "center", lineHeight: 1.6 }}>
              오른쪽 <span style={{ color: T.accent }}>● 포트</span>에서 드래그해 연결하세요
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function OStep5({ T, data, setData }) {
  const roles   = data.roles || BASE_ROLES.map(r => ({ ...r }));
  const members = data.members || [];
  const assigns = data.roleAssignments || {};
  const [supportCounts, setSupportCounts] = useState({});
  const [showRoleInp,   setShowRoleInp]   = useState(false);
  const [roleInp,       setRoleInp]       = useState("");
  const [editingEmoji,  setEditingEmoji]  = useState(null);
  const [emojiInp,      setEmojiInp]      = useState("");
  const [aiLoading,     setAiLoading]     = useState(false);
  const [aiWorkload,    setAiWorkload]    = useState(data.aiWorkload || null);
  const ROLE_COLORS = ["#6366f1","#10b981","#f59e0b","#ec4899","#3b82f6","#ef4444","#8b5cf6","#f97316"];
  const EMOJI_PRESETS = ["⭐","🔥","💡","🎯","🛠️","📊","🎤","🖥️","🔍","🏆","✍️","🤝","🎨","📋","⚙️","🚀"];

  const getSupportCount = mId => supportCounts[mId] ?? 2;

  const upd = (mId, key, rId) => setData(d => ({
    ...d, roleAssignments: { ...d.roleAssignments, [mId]: { ...(d.roleAssignments?.[mId] || {}), [key]: rId } }
  }));

  const addRole = () => {
    const name = roleInp.trim(); if (!name) return;
    const newRole = { id: uid(), name, icon: "⭐", color: ROLE_COLORS[roles.length % ROLE_COLORS.length] };
    setData(d => ({ ...d, roles: [...(d.roles || BASE_ROLES.map(x => ({ ...x }))), newRole] }));
    setRoleInp(""); setShowRoleInp(false);
  };
  const deleteRole = roleId => {
    const newAssigns = { ...assigns };
    Object.keys(newAssigns).forEach(mId => {
      const a = { ...newAssigns[mId] };
      Object.keys(a).forEach(k => { if (a[k] === roleId) delete a[k]; });
      newAssigns[mId] = a;
    });
    setData(d => ({ ...d, roles: (d.roles || BASE_ROLES.map(x => ({...x}))).filter(r => r.id !== roleId), roleAssignments: newAssigns }));
  };
  const updateRoleEmoji = (roleId, emoji) => {
    setData(d => ({ ...d, roles: (d.roles || BASE_ROLES.map(x => ({...x}))).map(r => r.id === roleId ? { ...r, icon: emoji } : r) }));
    setEditingEmoji(null); setEmojiInp("");
  };
  const addSupport = mId => setSupportCounts(c => ({ ...c, [mId]: (c[mId] ?? 2) + 1 }));
  const removeSupport = mId => {
    const cur = getSupportCount(mId);
    if (cur <= 0) return;
    const key = `support${cur}`;
    const newAssigns = { ...assigns, [mId]: { ...(assigns[mId] || {}) } };
    delete newAssigns[mId][key];
    setData(d => ({ ...d, roleAssignments: newAssigns }));
    setSupportCounts(c => ({ ...c, [mId]: cur - 1 }));
  };

  // AI 작업량/난이도 추천
  const getAiWorkload = async () => {
    if (!roles.length || !members.length) return;
    setAiLoading(true);
    try {
      const procs = (data.procedures || []).map(p => p.name);
      const roleNames = roles.map(r => r.name);
      const { text } = await callClaude({
        prompt: `프로젝트 대주제: "${data.topic || "미설정"}"
절차: ${procs.join(", ") || "미설정"}
역할 목록: ${roleNames.join(", ")}

위 정보를 바탕으로 각 역할의 예상 작업량(상/중/하)과 난이도(상/중/하), 한 줄 설명을 추천해줘.
반드시 JSON만 출력: {"roles":[{"name":"역할명","workload":"상","difficulty":"중","desc":"한 줄 설명"}]}`,
        maxTokens: 800,
      });
      const parsed = JSON.parse(text.replace(/```json|```/g,"").trim());
      const result = parsed.roles || [];
      setAiWorkload(result);
      setData(d => ({ ...d, aiWorkload: result }));
    } catch { }
    finally { setAiLoading(false); }
  };

  // 멤버의 현재 배정된 리드/서포트 역할 요약
  const getMemberRoleSummary = (mId) => {
    const a = assigns[mId] || {};
    const leadRole = roles.find(r => r.id === a.lead);
    const supports = Array.from({length: getSupportCount(mId)}, (_,i) => roles.find(r => r.id === a[`support${i+1}`])).filter(Boolean);
    return { leadRole, supports };
  };

  return (
    <div>
      <SH T={T} n={5} title="역할을 분담하세요 🎭"
        sub="리드(주도적 역할)와 서포트(보조 역할)를 지정하세요. AI로 역할별 작업량·난이도를 추천받을 수 있습니다." />

      {/* 지도교수 확인 */}
      {(data.advisorAccountId || data.advisorUsername || data.courseName) && (
        <div style={{ marginBottom:16, padding:"12px 16px", background: data.advisorAccountId?`${T.success}08`:`${T.warn}08`, border:`1px solid ${data.advisorAccountId?T.success+"33":T.warn+"55"}`, borderRadius:10, display:"flex", alignItems:"center", gap:10 }}>
          <span style={{ fontSize:18 }}>{data.advisorAccountId?"✅":"⚠️"}</span>
          <div style={{ flex:1 }}>
            {data.advisorAccountId
              ? <p style={{ color:T.text, fontSize:12, fontWeight:700 }}>지도교수: {data.advisorName||data.advisorUsername}
                  {data.courseName&&<span style={{ marginLeft:8, padding:"2px 8px", background:`${T.accent}15`, color:T.accent, borderRadius:100, fontSize:11 }}>📚 {data.courseName}</span>}
                </p>
              : <p style={{ color:T.warn, fontSize:12, fontWeight:700 }}>교수 ID "{data.advisorUsername}" 입력됨 — 생성 시 자동 연결
                  {data.courseName&&<span style={{ marginLeft:8, padding:"2px 8px", background:`${T.accent}15`, color:T.accent, borderRadius:100, fontSize:11 }}>📚 {data.courseName}</span>}
                </p>}
          </div>
        </div>
      )}

      {/* 역할 목록 */}
      <div style={{ background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:12, padding:"13px 14px", marginBottom:16 }}>
        <p style={{ color:T.textSub, fontSize:11, fontWeight:700, marginBottom:10, textTransform:"uppercase", letterSpacing:.5 }}>역할 목록</p>
        <div style={{ display:"flex", flexWrap:"wrap", gap:7, marginBottom:10 }}>
          {roles.map(r => (
            <span key={r.id} style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"5px 8px 5px 10px", background:`${r.color}18`, border:`1px solid ${r.color}55`, borderRadius:100, color:r.color, fontSize:12, fontWeight:600 }}>
              <button onClick={()=>{ setEditingEmoji(r.id); setEmojiInp(r.icon); }} style={{ ...SS.btnReset, fontSize:14, lineHeight:1 }} title="이모지 변경">{r.icon}</button>
              {r.name}
              <button onClick={()=>deleteRole(r.id)} style={{ width:15, height:15, borderRadius:"50%", background:`${r.color}30`, border:"none", color:r.color, cursor:"pointer", padding:0, display:"inline-flex", alignItems:"center", justifyContent:"center", fontSize:10 }}
                onMouseEnter={e=>{ e.currentTarget.style.background=T.danger+"33"; e.currentTarget.style.color=T.danger; }}
                onMouseLeave={e=>{ e.currentTarget.style.background=`${r.color}30`; e.currentTarget.style.color=r.color; }}>×</button>
            </span>
          ))}
        </div>
        {editingEmoji && (
          <div style={{ padding:"12px 14px", background:T.surface, border:`1px solid ${T.accent}`, borderRadius:10, marginBottom:10 }}>
            <p style={{ color:T.textSub, fontSize:11, fontWeight:700, marginBottom:8 }}>이모지 선택</p>
            <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginBottom:10 }}>
              {EMOJI_PRESETS.map(e => (
                <button key={e} onClick={()=>updateRoleEmoji(editingEmoji,e)} style={{ width:34, height:34, fontSize:18, background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8, cursor:"pointer" }}>{e}</button>
              ))}
            </div>
            <div style={{ display:"flex", gap:7 }}>
              <input autoFocus value={emojiInp} onChange={e=>setEmojiInp(e.target.value)} placeholder="직접 입력"
                style={{ width:60, padding:"6px 10px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:7, color:T.text, fontSize:14, outline:"none", fontFamily:"inherit", textAlign:"center" }} />
              <button onClick={()=>updateRoleEmoji(editingEmoji,emojiInp||"⭐")} style={{ padding:"6px 13px", background:T.accent, border:"none", borderRadius:7, color:"#fff", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>적용</button>
              <button onClick={()=>setEditingEmoji(null)} style={{ padding:"6px 11px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:7, color:T.textSub, fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>취소</button>
            </div>
          </div>
        )}
        {showRoleInp ? (
          <div style={{ display:"flex", gap:7 }}>
            <input autoFocus value={roleInp} onChange={e=>setRoleInp(e.target.value)}
              onKeyDown={e=>{ if(e.key==="Enter") addRole(); if(e.key==="Escape"){ setShowRoleInp(false); setRoleInp(""); }}}
              placeholder="역할 이름 입력 후 Enter"
              style={{ flex:1, padding:"7px 11px", background:T.surface, border:`1px solid ${T.accent}`, borderRadius:8, color:T.text, fontSize:12, outline:"none", fontFamily:"inherit" }} />
            <button onClick={addRole} style={{ padding:"7px 14px", background:T.accent, border:"none", borderRadius:8, color:"#fff", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>추가</button>
            <button onClick={()=>{ setShowRoleInp(false); setRoleInp(""); }} style={{ padding:"7px 11px", background:T.surface, border:`1px solid ${T.border2}`, borderRadius:8, color:T.textSub, fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>취소</button>
          </div>
        ) : (
          <button onClick={()=>setShowRoleInp(true)} style={{ display:"inline-flex", alignItems:"center", gap:6, padding:"5px 12px", background:T.surface, border:`1px dashed ${T.border2}`, borderRadius:100, color:T.textMuted, fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>
            <SVG d={I.plus} size={11}/> 역할 추가
          </button>
        )}
      </div>

      {/* AI 작업량·난이도 추천 */}
      <div style={{ marginBottom:20 }}>
        <button onClick={getAiWorkload} disabled={aiLoading||!roles.length}
          style={{ display:"flex", alignItems:"center", gap:8, padding:"9px 18px", background:aiLoading?T.border2:`${T.accent}15`, border:`1px solid ${T.accent}44`, borderRadius:9, color:aiLoading?T.textMuted:T.accent, fontSize:12, fontWeight:700, cursor:aiLoading?"default":"pointer", fontFamily:"inherit" }}>
          {aiLoading ? "🤖 분석 중..." : "🤖 AI 역할별 작업량·난이도 추천"}
        </button>
        {aiWorkload && aiWorkload.length > 0 && (
          <div style={{ marginTop:10, display:"flex", flexWrap:"wrap", gap:8 }}>
            {aiWorkload.map((r,i) => {
              const wColor = r.workload==="상"?T.danger:r.workload==="중"?T.warn:T.success;
              const dColor = r.difficulty==="상"?T.danger:r.difficulty==="중"?T.warn:T.success;
              return (
                <div key={i} style={{ padding:"10px 14px", background:T.surface, border:`1px solid ${T.border}`, borderRadius:10, minWidth:160, flex:"1 1 160px" }}>
                  <p style={{ color:T.text, fontSize:12, fontWeight:700, marginBottom:5 }}>{r.name}</p>
                  <div style={{ display:"flex", gap:6, marginBottom:5 }}>
                    <span style={{ fontSize:10, padding:"2px 7px", borderRadius:100, background:`${wColor}15`, color:wColor, fontWeight:700 }}>작업량 {r.workload}</span>
                    <span style={{ fontSize:10, padding:"2px 7px", borderRadius:100, background:`${dColor}15`, color:dColor, fontWeight:700 }}>난이도 {r.difficulty}</span>
                  </div>
                  <p style={{ color:T.textMuted, fontSize:10, lineHeight:1.5 }}>{r.desc}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 리드/서포트 구분 안내 */}
      <div style={{ display:"flex", gap:10, marginBottom:16 }}>
        <div style={{ flex:1, padding:"10px 14px", background:`${T.accent}08`, border:`2px solid ${T.accent}`, borderRadius:10, display:"flex", alignItems:"center", gap:8 }}>
          <span style={{ fontSize:18 }}>🌟</span>
          <div>
            <p style={{ color:T.accent, fontSize:12, fontWeight:800 }}>리드 역할</p>
            <p style={{ color:T.textMuted, fontSize:10 }}>주도적으로 작업을 이끄는 역할 · 가중치 0.8</p>
          </div>
        </div>
        <div style={{ flex:1, padding:"10px 14px", background:`${T.success}08`, border:`2px solid ${T.success}`, borderRadius:10, display:"flex", alignItems:"center", gap:8 }}>
          <span style={{ fontSize:18 }}>🤝</span>
          <div>
            <p style={{ color:T.success, fontSize:12, fontWeight:800 }}>서포트 역할</p>
            <p style={{ color:T.textMuted, fontSize:10 }}>리드를 보조하는 역할 · 가중치 0.2 (나눔)</p>
          </div>
        </div>
      </div>

      {/* 팀원별 역할 배정 */}
      {members.length === 0 ? <p style={{ color:T.textMuted, fontSize:13 }}>팀원이 없습니다.</p>
        : members.map(m => {
          const supCount = getSupportCount(m.id);
          const { leadRole, supports } = getMemberRoleSummary(m.id);
          const hasLead = !!leadRole;
          return (
            <div key={m.id} style={{
              padding:"13px 15px",
              background:T.surface,
              // 리드 배정 여부에 따라 테두리 색 다르게
              border:`2px solid ${hasLead ? T.accent+"66" : T.border}`,
              borderRadius:11,
              marginBottom:9,
            }}>
              <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:12 }}>
                <div style={{ display:"flex", alignItems:"center", gap:7 }}>
                  {/* 아바타 — 리드면 accent, 서포트만이면 success */}
                  <div style={{ width:28, height:28, borderRadius:"50%", background:hasLead?T.accent:T.success, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", fontSize:11, fontWeight:700, border:`2px solid ${hasLead?T.accent:T.success}` }}>
                    {m.name[0]}
                  </div>
                  <div>
                    <span style={{ color:T.text, fontSize:13, fontWeight:700 }}>{m.name}</span>
                    {/* 현재 배정된 역할 미리보기 뱃지 */}
                    <div style={{ display:"flex", gap:4, marginTop:2 }}>
                      {leadRole && (
                        <span style={{ fontSize:9, padding:"1px 6px", borderRadius:100, background:`${T.accent}18`, color:T.accent, fontWeight:700, border:`1px solid ${T.accent}44` }}>
                          🌟 리드 · {leadRole.icon} {leadRole.name}
                        </span>
                      )}
                      {supports.map((s,i) => (
                        <span key={i} style={{ fontSize:9, padding:"1px 6px", borderRadius:100, background:`${T.success}15`, color:T.success, fontWeight:700, border:`1px solid ${T.success}44` }}>
                          🤝 서포트 · {s.icon} {s.name}
                        </span>
                      ))}
                      {!leadRole && supports.length === 0 && (
                        <span style={{ fontSize:9, color:T.textMuted }}>역할 미배정</span>
                      )}
                    </div>
                  </div>
                </div>
                <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                  <span style={{ fontSize:10, color:T.textMuted }}>서포트 {supCount}개</span>
                  <button onClick={()=>removeSupport(m.id)} disabled={supCount<=0}
                    style={{ width:22, height:22, borderRadius:6, background:supCount>0?T.surfaceHover:T.border, border:`1px solid ${T.border2}`, color:supCount>0?T.textSub:T.textMuted, fontSize:14, cursor:supCount>0?"pointer":"default", display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"inherit" }}>−</button>
                  <button onClick={()=>addSupport(m.id)}
                    style={{ width:22, height:22, borderRadius:6, background:T.surfaceHover, border:`1px solid ${T.border2}`, color:T.textSub, fontSize:14, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"inherit" }}>+</button>
                </div>
              </div>

              {/* 리드 + 서포트 슬롯 */}
              <div style={{ display:"grid", gridTemplateColumns:`repeat(${Math.min(supCount+1, 4)}, 1fr)`, gap:8 }}>
                {/* 리드 슬롯 — 강조 스타일 */}
                <div style={{ background:`${T.accent}06`, border:`1px solid ${T.accent}33`, borderRadius:8, padding:"8px 10px" }}>
                  <label style={{ display:"block", color:T.accent, fontSize:10, marginBottom:4, fontWeight:800 }}>🌟 리드</label>
                  <select value={(assigns[m.id]||{}).lead||""} onChange={e=>upd(m.id,"lead",e.target.value)}
                    style={{ width:"100%", padding:"6px 8px", background:T.surfaceHover, border:`1px solid ${T.accent}44`, borderRadius:7, color:T.text, fontSize:11, outline:"none", fontFamily:"inherit" }}>
                    <option value="">선택</option>
                    {roles.map(r=><option key={r.id} value={r.id}>{r.icon} {r.name}</option>)}
                  </select>
                </div>
                {/* 서포트 슬롯들 */}
                {Array.from({length:supCount},(_,i)=>{
                  const key=`support${i+1}`;
                  return (
                    <div key={key} style={{ background:`${T.success}06`, border:`1px solid ${T.success}33`, borderRadius:8, padding:"8px 10px" }}>
                      <label style={{ display:"block", color:T.success, fontSize:10, marginBottom:4, fontWeight:700 }}>🤝 서포트 {i+1}</label>
                      <select value={(assigns[m.id]||{})[key]||""} onChange={e=>upd(m.id,key,e.target.value)}
                        style={{ width:"100%", padding:"6px 8px", background:T.surfaceHover, border:`1px solid ${T.success}44`, borderRadius:7, color:T.text, fontSize:11, outline:"none", fontFamily:"inherit" }}>
                        <option value="">선택</option>
                        {roles.map(r=><option key={r.id} value={r.id}>{r.icon} {r.name}</option>)}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })
      }
    </div>
  );
}
// ─── PROJECT SCREEN ──────────────────────────────────────
function ProjectScreen({ T, dark, setDark, project, tab, setTab, loginName, currentAccount, onUpdate, onUpdateProject, onDeleteProject, onRegenCode, onTaskChange, onAddTask, onDeleteTask, onAddProcedure, onUpdateProcedure, onDeleteProcedure, onReorderProcedures, onFileUpload, notify, onBack, onGoHome, notifications, onClearNotif, onAddNotif, sideCollapsed, onSideCollapse, projects = [] }) {
  const isOwner = currentAccount && project.ownerAccountId === currentAccount.id;
  const total = project.procedures.reduce((a, s) => a + s.tasks.length, 0);
  const done  = project.procedures.reduce((a, s) => a + s.tasks.filter(t => t.status === "done").length, 0);
  const pct   = total ? Math.round(done / total * 100) : 0;
  const sideW = sideCollapsed ? 60 : 220;

  // ── 구성원 추가 (팀장 전용)
  const handleAddMember = async (account) => {
    try {
      // users 테이블에서 account_id로 기존 user 조회
      let userId;
      const { data: existingUser } = await supabase.from("users").select("id").eq("account_id", account.id).maybeSingle();
      if (existingUser) {
        userId = existingUser.id;
      } else {
        const { data: newUser, error: uErr } = await supabase.from("users").insert({ name: account.name, account_id: account.id }).select().single();
        if (uErr) throw uErr;
        userId = newUser.id;
      }
      await sbAcceptInvite(project.id, account.id, userId, "member");
      // 실시간 구독 외에도 즉시 프로젝트 재조회로 UI 즉시 반영
      const [projData, rolesData] = await Promise.all([
        supabase.from("projects").select(`
          id, name, topic, start_date, end_date, owner_account_id, invite_code, created_at, flow_graph, gantt_edit_perm, meeting_slots, advisor_account_id,
          procedures ( id, name, icon, color, order_index, tasks ( id, procedure_id, title, member_id, status, note, files, deadline, comments, start_date, start_time, deadline_time, locked, helpers ) ),
          project_members ( id, user_id, account_id, role, users ( id, name, account_id ) )
        `).eq("id", project.id).single(),
        supabase.from("member_roles").select("*").eq("project_id", project.id),
      ]);
      if (projData.data && onUpdate) {
        const { dbProjectToApp: _ } = {};
        const updated = dbProjectToApp(projData.data, rolesData.data || []);
        onUpdate(updated);
      }
      notify(`✅ ${account.name}님이 구성원으로 추가되었습니다.`);
    } catch(e) { notify("추가 실패: " + e.message, "err"); }
  };

  // ── 구성원 삭제 (팀장 전용) — 담당 작업은 그대로 두고 멤버만 제거
  const handleRemoveMember = async (member) => {
    // Optimistic update: 즉시 로컬 반영
    const optimisticProject = { ...project, members: project.members.filter(m => m.id !== member.id) };
    if (onUpdate) onUpdate(optimisticProject);
    try {
      const { error: pmErr } = await supabase.from("project_members")
        .delete().eq("project_id", project.id).eq("user_id", member.id);
      if (pmErr) throw pmErr;
      await supabase.from("member_roles").delete()
        .eq("project_id", project.id).eq("user_id", member.id);
      notify(`${member.name}님이 구성원에서 제거되었습니다. 담당 작업은 유지됩니다.`);
    } catch(e) {
      // 실패 시 롤백
      if (onUpdate) onUpdate(project);
      notify("삭제 실패: " + e.message, "err");
    }
  };

  // ── 역할 업데이트 (팀장 전용) — DB 저장 후 재조회로 즉시 반영
  const handleUpdateMemberRole = async (member, roleKeyOrDraft, roleData) => {
    const typeMap = { lead: "main", support1: "sub1", support2: "sub2" };

    // 공통: DB 저장 후 project 재조회 → onUpdate
    const refetch = async () => {
      const [projData, rolesData] = await Promise.all([
        supabase.from("projects").select(`
          id, name, topic, start_date, end_date, owner_account_id, invite_code, created_at, flow_graph, gantt_edit_perm, meeting_slots, advisor_account_id,
          procedures ( id, name, icon, color, order_index,
            tasks ( id, procedure_id, title, member_id, status, note, files, deadline, comments, start_date, start_time, deadline_time, locked, helpers )
          ),
          project_members ( id, user_id, account_id, role, users ( id, name, account_id ) )
        `).eq("id", project.id).single(),
        supabase.from("member_roles").select("*").eq("project_id", project.id),
      ]);
      if (projData.data && onUpdate) {
        onUpdate(dbProjectToApp(projData.data, rolesData.data || []));
      }
    };

    // ── 배치 저장 (RoleEditPanel 저장 버튼: draftRoles 전체 객체)
    if (roleKeyOrDraft !== null && typeof roleKeyOrDraft === "object" && !("name" in roleKeyOrDraft)) {
      const draftRoles = roleKeyOrDraft;
      try {
        await supabase.from("member_roles").delete()
          .eq("project_id", project.id).eq("user_id", member.id);
        const inserts = Object.entries(draftRoles)
          .filter(([, val]) => val !== null)
          .map(([key, val]) => ({
            project_id: project.id, user_id: member.id,
            role_type: typeMap[key], role_name: val.name,
            role_icon: val.icon || "⭐", role_color: val.color || "#6366f1",
          }));
        if (inserts.length > 0) {
          const { error } = await supabase.from("member_roles").insert(inserts);
          if (error) throw error;
        }
        await refetch();
        notify("역할이 저장되었습니다.");
      } catch(e) { notify("역할 변경 실패: " + e.message, "err"); throw e; }
      return;
    }

    // ── 단일 역할 변경
    const roleKey = roleKeyOrDraft;
    const roleType = typeMap[roleKey];
    if (!roleType) return;
    try {
      await supabase.from("member_roles").delete()
        .eq("project_id", project.id).eq("user_id", member.id).eq("role_type", roleType);
      if (roleData) {
        const { error } = await supabase.from("member_roles").insert({
          project_id: project.id, user_id: member.id,
          role_type: roleType, role_name: roleData.name,
          role_icon: roleData.icon || "⭐", role_color: roleData.color || "#6366f1",
        });
        if (error) throw error;
      }
      await refetch();
    } catch(e) { notify("역할 변경 실패: " + e.message, "err"); throw e; }
  };

  const TABS = [
    { id: "dashboard",    icon: "📊", label: "대시보드", group: "대시보드" },
    { id: "tasks",        icon: "✅", label: "작업 관리", group: "작업" },
    { id: "gantt",        icon: "📅", label: "스케줄",   group: "작업" },
    { id: "mytasks",      icon: "🙋", label: "내 작업",  group: "작업" },
    { id: "meeting",      icon: "🗓️", label: "회의 조율", group: "작업" },
    { id: "contribution", icon: "📈", label: "기여도",   group: "분석" },
    { id: "settings",     icon: "⚙️", label: "설정",    group: "설정" },
  ];

  return (
    <div style={{ minHeight: "100vh", background: T.bg, display: "flex", fontFamily: "'Pretendard','Apple SD Gothic Neo',sans-serif" }}>
      <Sidebar T={T} dark={dark} setDark={setDark} loginName={loginName} currentAccount={currentAccount}
        activeItem={tab} items={TABS} onItemClick={t => {
          setTab(t);
          try { const raw = localStorage.getItem(SESSION_KEY); const sess = raw ? JSON.parse(raw) : {}; localStorage.setItem(SESSION_KEY, JSON.stringify({ ...sess, lastTab: t })); } catch {}
        }}
        projectInfo={{ name: project.name, pct }}
        notifications={notifications} onClearNotif={onClearNotif} onAddNotif={onAddNotif}
        collapsed={sideCollapsed} onCollapse={onSideCollapse}
        onGoHome={onGoHome || onBack}
        projectMembers={project.members.map(m => ({ id: m.id, name: m.name, accountId: m.accountId, role: m.role }))}
        extra={
          <div style={{ display:"flex", alignItems:"center", gap: 8, marginTop: 6 }}>
            <button onClick={onBack} style={{ display:"flex", alignItems:"center", gap: 5, color: T.textMuted, fontSize: 11, background: "none", border: `1px solid ${T.border2}`, borderRadius: 6, cursor: "pointer", padding: "4px 8px", fontFamily: "inherit" }}>← 목록</button>
            {isOwner
              ? <span style={{ fontSize: 10, padding: "2px 7px", borderRadius: 100, background: `${T.accent}20`, color: T.accent, fontWeight: 700 }}>오너</span>
              : <span style={{ fontSize: 10, padding: "2px 7px", borderRadius: 100, background: `${T.success}15`, color: T.success, fontWeight: 700 }}>구성원</span>}
          </div>
        } />
      <div style={{ marginLeft: sideW, flex: 1, padding: "32px 36px", minWidth: 0, overflowX: "hidden", transition: "margin-left .2s cubic-bezier(.4,0,.2,1)" }}>
        {tab === "dashboard" && <DashTab T={T} project={project} pct={pct} onAddProcedure={onAddProcedure} onUpdateProcedure={onUpdateProcedure} onDeleteProcedure={onDeleteProcedure} onReorderProcedures={onReorderProcedures} onTaskChange={onTaskChange} notify={notify} onUpdateFlowGraph={async (newGraph) => { try { await supabase.from("projects").update({ flow_graph: newGraph }).eq("id", project.id); } catch(e) { notify("흐름 저장 실패: "+e.message, "err"); } }} />}
        {tab === "tasks"     && <TasksTab T={T} project={project} loginName={loginName} onTaskChange={onTaskChange} onAddTask={onAddTask} onDeleteTask={onDeleteTask} onAddProcedure={onAddProcedure} onUpdateProcedure={onUpdateProcedure} onDeleteProcedure={onDeleteProcedure} onFileUpload={onFileUpload} notify={notify} onUpdateFlowGraph={async (newGraph) => { try { await supabase.from("projects").update({ flow_graph: newGraph }).eq("id", project.id); } catch(e) { notify("흐름 저장 실패: "+e.message, "err"); } }} />}
        {tab === "gantt"     && <CalendarTab T={T} project={project} onTaskChange={onTaskChange} onAddTask={onAddTask} isOwner={isOwner} />}
        {tab === "calendar"  && <CalendarTab T={T} project={project} onTaskChange={onTaskChange} onAddTask={onAddTask} isOwner={isOwner} />}
        {tab === "mytasks"   && <MyTasksTab T={T} project={project} loginName={loginName} onTaskChange={onTaskChange} onDeleteTask={onDeleteTask} onFileUpload={onFileUpload} notify={notify} isOwner={isOwner} currentAccount={currentAccount} />}
        {tab === "meeting"   && <MeetingTab T={T} project={project} loginName={loginName} currentAccount={currentAccount} notify={notify}
          projects={projects}
          onUpdateSlots={async (slots) => {
            try {
              await sbUpdateMeetingSlots(project.id, slots);
              // 전체 project 객체에 meetingSlots 병합해서 로컬 상태 즉시 갱신
              onUpdate({ ...project, meetingSlots: slots });
            } catch(e) { notify("저장 실패: " + e.message, "err"); }
          }} />}
        {tab === "contribution" && <ContributionTab T={T} project={project} isOwner={isOwner} notify={notify}
          onUpdateProject={async (updates) => { try { await sbUpdateProject(project.id, updates); await onUpdateProject(updates); } catch(e) { notify("저장 실패: " + e.message, "err"); } }} />}
        {tab === "settings"  && <SettingsTab T={T} project={project} isOwner={isOwner} onUpdateProject={onUpdateProject} onDeleteProject={onDeleteProject} onRegenCode={onRegenCode} notify={notify} onBack={onBack}
          onAddMember={isOwner ? handleAddMember : undefined}
          onRemoveMember={isOwner ? handleRemoveMember : undefined}
          onUpdateMemberRole={isOwner ? handleUpdateMemberRole : undefined} />}
      </div>
    </div>
  );
}

// ─── MEETING TAB (When2Meet 스타일 회의 조율) ───────────────────
function MeetingTab({ T, project, loginName, currentAccount, notify, onUpdateSlots, projects = [] }) {
  const members = project.members;
  const me = members.find(m => m.name === loginName || m.accountId === currentAccount?.id);
  const myId = me?.id || loginName;

  const [meetingData, setMeetingData] = useState(() => project.meetingSlots || {});
  // project.meetingSlots 변경 시(탭 복귀, 저장 후 동기화) meetingData 갱신
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    setMeetingData(project.meetingSlots || {});
  }, [JSON.stringify(project.meetingSlots)]);

  const saveSlots = async (newData) => {
    setMeetingData(newData);
    if (onUpdateSlots) await onUpdateSlots(newData);
  };

  // ── 주 선택
  const getMonday = (d) => { const day = d.getDay(); const diff = d.getDate() - day + (day === 0 ? -6 : 1); const m = new Date(d); m.setDate(diff); m.setHours(0,0,0,0); return m; };
  const [weekStart, setWeekStart] = useState(() => getMonday(new Date()));
  const days = Array.from({length:7}, (_,i) => { const d = new Date(weekStart); d.setDate(d.getDate()+i); return d; });
  const dayLabels = ["월","화","수","목","금","토","일"];

  // 30분 단위 슬롯 (08:00 ~ 23:30)
  const timeSlots = Array.from({length:16}, (_,i) => i+8).flatMap(h => [
    { hour: h, minute: 0 },
    { hour: h, minute: 30 },
  ]);

  // ── 슬롯 키 헬퍼
  // 신형: "YYYY-MM-DD_H_M" (예: "2024-01-15_9_30")
  // 구형: "YYYY-MM-DD_H"   (예: "2024-01-15_9") — 하위 호환
  const slotKey = (di, h, m, dayArr) => {
    const src = dayArr || days;
    const d = src[di];
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}_${h}_${m}`;
  };
  const slotKeyLegacy = (di, h, dayArr) => {
    const src = dayArr || days;
    const d = src[di];
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}_${h}`;
  };
  const isLegacyKey = (key) => /^\d{4}-\d{2}-\d{2}_\d+$/.test(key);

  // 슬롯 가능 여부 (신구 키 모두 확인)
  const isSlotAvail = (memberId, di, h, m) => {
    const avail = meetingData[memberId]?.available || {};
    return !!(avail[slotKey(di, h, m)] || avail[slotKeyLegacy(di, h)]);
  };
  const countAvail = (di, h, m) => members.filter(mem => isSlotAvail(mem.id, di, h, m)).length;
  const maxCount = members.length || 1;

  // 구형 1시간 키 → 신형 30분 키로 마이그레이션 (팝업 열 때 적용)
  const migrateAvail = (avail) => {
    const out = {};
    Object.entries(avail).forEach(([k, v]) => {
      if (isLegacyKey(k)) { out[k + '_0'] = v; out[k + '_30'] = v; }
      else { out[k] = v; }
    });
    return out;
  };

  // ── 팝업 상태
  const [showPopup, setShowPopup] = useState(false);
  const [popupAvail, setPopupAvail] = useState({});
  const [popupWeekStart, setPopupWeekStart] = useState(() => getMonday(new Date()));
  const popupDays = Array.from({length:7}, (_,i) => { const d = new Date(popupWeekStart); d.setDate(d.getDate()+i); return d; });

  // ── 드래그 선택 상태 (mousedown → mousemove → mouseup)
  const [dragState, setDragState] = useState(null);
  // dragState = { painting: true|false (선택=true/해제=false), startKey, keys: Set }

  const openPopup = () => {
    const cur = meetingData[myId]?.available || {};
    setPopupAvail(migrateAvail(cur));
    setPopupWeekStart(weekStart);
    setShowPopup(true);
  };
  const savePopup = async () => {
    const cur = meetingData[myId] || { available:{}, timetable:[] };
    const newData = { ...meetingData, [myId]: { ...cur, available: popupAvail } };
    await saveSlots(newData);
    setShowPopup(false);
    notify("가능 시간이 저장되었습니다.");
  };

  // 팝업 클릭/드래그 토글
  const togglePopupSlot = (di, h, m) => {
    const key = slotKey(di, h, m, popupDays);
    setPopupAvail(prev => {
      const n = { ...prev };
      if (n[key]) delete n[key];
      else n[key] = true;
      return n;
    });
  };

  // ── 클릭/드래그 완전 분리
  // - 클릭: mousedown → mouseup (같은 셀) → toggle
  // - 드래그: mousedown → 다른 셀 mouseenter → 연속 paint
  const dragActive = useRef(false);
  const dragPainting = useRef(true);
  const mouseDownKey = useRef(null);

  const handleSlotMouseDown = (di, h, m, blocked) => {
    if (blocked) return;
    const key = slotKey(di, h, m, popupDays);
    mouseDownKey.current = key;
    dragActive.current = false;
    dragPainting.current = !popupAvail[key];
  };

  const handleSlotMouseEnter = (di, h, m, blocked) => {
    if (blocked || mouseDownKey.current === null) return;
    const key = slotKey(di, h, m, popupDays);
    if (key === mouseDownKey.current) return;
    // 다른 셀로 이동했으므로 드래그 시작
    dragActive.current = true;
    mouseDownKey.current = null; // 클릭 추적 해제
    setPopupAvail(prev => {
      const n = { ...prev };
      if (dragPainting.current) n[key] = true;
      else delete n[key];
      return n;
    });
    setDragState({ painting: dragPainting.current, keys: new Set([key]) });
  };

  const handleSlotMouseEnterDrag = (di, h, m, blocked) => {
    if (!dragActive.current || blocked) return;
    const key = slotKey(di, h, m, popupDays);
    setPopupAvail(prev => {
      const n = { ...prev };
      if (dragPainting.current) n[key] = true;
      else delete n[key];
      return n;
    });
  };

  const handleSlotClick = (di, h, m, blocked) => {
    if (blocked || dragActive.current) return;
    togglePopupSlot(di, h, m);
  };

  const handleSlotMouseUp = () => {
    mouseDownKey.current = null;
    dragActive.current = false;
    setDragState(null);
  };

  // 요일 전체 선택/해제
  const toggleDayAll = (di) => {
    const availableSlots = timeSlots.filter(({hour:h, minute:m}) => !isBlockedByTimetable(di, h, m));
    const allSelected = availableSlots.every(({hour:h, minute:m}) => !!popupAvail[slotKey(di, h, m, popupDays)]);
    setPopupAvail(prev => {
      const n = { ...prev };
      availableSlots.forEach(({hour:h, minute:m}) => {
        const key = slotKey(di, h, m, popupDays);
        if (allSelected) delete n[key];
        else n[key] = true;
      });
      return n;
    });
  };

  // 시간대 행 전체 선택/해제
  const toggleHourAll = (h, m) => {
    const availableDays = [0,1,2,3,4,5,6].filter(di => !isBlockedByTimetable(di, h, m));
    const allSelected = availableDays.every(di => !!popupAvail[slotKey(di, h, m, popupDays)]);
    setPopupAvail(prev => {
      const n = { ...prev };
      availableDays.forEach(di => {
        const key = slotKey(di, h, m, popupDays);
        if (allSelected) delete n[key];
        else n[key] = true;
      });
      return n;
    });
  };

  // ── 시간표 데이터
  const myData = meetingData[myId] || { available:{}, timetable:[] };
  // accounts.timetable_slots 에서 가져온 시간표를 myData.timetable 폴백으로 사용
  const [accountTimetable, setAccountTimetable] = useState([]);
  useEffect(() => {
    if (!currentAccount?.id) return;
    supabase.from("accounts").select("timetable_slots").eq("id", currentAccount.id).maybeSingle()
      .then(({ data }) => {
        if (data?.timetable_slots) {
          try { setAccountTimetable(JSON.parse(data.timetable_slots)); } catch {}
        }
      }).catch(() => {});
  }, [currentAccount?.id]);
  const myTimetable = myData.timetable?.length > 0 ? myData.timetable : accountTimetable;

  // 타 프로젝트에서 내가 이미 예약된 회의 시간 수집 (현재 프로젝트 제외)
  // meetingData 저장 키는 myId (me?.id || loginName) 이므로 동일하게 사용
  const crossProjectBlockedSlots = useMemo(() => {
    const blocked = new Set();
    (projects || []).forEach(p => {
      if (p.id === project.id) return;
      const pMeetingData = p.meetingSlots || {};
      // myId (member id) 또는 accountId 두 가지 키로 모두 조회
      const keys = [myId];
      if (currentAccount?.id && currentAccount.id !== myId) keys.push(currentAccount.id);
      keys.forEach(k => {
        const myPData = pMeetingData[k];
        if (!myPData?.available) return;
        Object.entries(myPData.available).forEach(([key, val]) => {
          if (val === true || val === "confirmed") blocked.add(key);
        });
      });
    });
    return blocked;
  }, [JSON.stringify((projects||[]).map(p=>p.meetingSlots)), project.id, myId, currentAccount?.id]);

  // 슬롯이 시간표(수업+버퍼)에 의해 막혀 있는지 확인
  // 버퍼: 수업 종료 후 첫 30분 슬롯 추가 차단 (끝나자마자 회의 불가 고려)
  // 내 다른 프로젝트에서 이미 확정된 회의 슬롯 (현재 프로젝트 제외)
  const isBlockedByTimetable = (di, h, m) => {
    // 1. 수업 시간표 차단
    const byTimetable = myTimetable.some(b => {
      if (b.dayIdx !== di) return false;
      const slotMins  = h * 60 + m;
      const slotEnd   = slotMins + 30;
      if (b.startHour !== undefined) {
        const startMins = b.startHour*60+(b.startMinute||0);
        const endMins   = b.endHour*60+(b.endMinute||0);
        if (slotMins < endMins && slotEnd > startMins) return true;
        const bufferStart = Math.ceil(endMins / 30) * 30;
        if (slotMins === bufferStart) return true;
        return false;
      }
      return b.hour === h;
    });
    if (byTimetable) return true;

    // 2. 다른 프로젝트에서 내가 선택한 시간 차단 (날짜 기반 키로 비교)
    const key = slotKey(di, h, m, popupDays);
    if (crossProjectBlockedSlots.has(key)) return true;

    return false;
  };

  // ── 에브리타임 이미지 파싱
  // pendingTimetable: null = 없음, array = AI 인식 후 사용자 확인 대기 중
  const [pendingTimetable, setPendingTimetable] = useState(null);

  const DAY_LABELS_KR = ["월","화","수","목","금","토","일"];

  const applyPendingTimetable = async (slots) => {
    const cur = meetingData[myId] || { available:{}, timetable:[] };
    const avail = { ...cur.available };
    // 수업 시간대 available에서 모두 제거 (모든 주의 키를 스캔)
    const allKeys = Object.keys(avail);
    allKeys.forEach(key => {
      // 키 형식: "YYYY-MM-DD_H_M" or "YYYY-MM-DD_H"
      const parts = key.split("_");
      if (parts.length < 2) return;
      const datePart = parts[0]; // "YYYY-MM-DD"
      const dateObj = new Date(datePart);
      if (isNaN(dateObj.getTime())) return;
      // 0=일,1=월,...6=토 → dayIdx: 월=0,...일=6
      const jsDay = dateObj.getDay();
      const dayIdx = jsDay === 0 ? 6 : jsDay - 1;
      const h = parseInt(parts[1]);
      const m = parts.length >= 3 ? parseInt(parts[2]) : 0;
      if (isNaN(h) || isNaN(m)) return;
      const slotMins = h * 60 + m;
      const shouldBlock = slots.some(s => {
        if (s.dayIdx !== dayIdx) return false;
        const startMins   = s.startHour * 60 + (s.startMinute || 0);
        const endMins     = s.endHour   * 60 + (s.endMinute   || 0);
        const slotEnd     = slotMins + 30;
        // 수업과 겹치는 슬롯
        if (slotMins < endMins && slotEnd > startMins) return true;
        // 버퍼: 수업 종료 직후 첫 30분 슬롯
        const bufferStart = Math.ceil(endMins / 30) * 30;
        if (slotMins === bufferStart) return true;
        return false;
      });
      if (shouldBlock) delete avail[key];
    });
    const cleanSlots = slots.map(({ _id, _color, ...rest }) => rest);
    const newData = { ...meetingData, [myId]: { ...cur, available: avail, timetable: cleanSlots } };
    await saveSlots(newData);
    if (showPopup) setPopupAvail(migrateAvail(avail));
    setPendingTimetable(null);
    notify(`✅ ${cleanSlots.length}개 수업이 시간표에 등록되었습니다. 해당 시간이 가능 시간에서 제외됩니다.`);
  };

  // ── 추천 시간대 (30분 단위)
  const bestSlots = (() => {
    const all = [];
    days.forEach((_, di) => {
      timeSlots.forEach(({hour:h, minute:m}) => {
        const cnt = countAvail(di, h, m);
        if (cnt > 0) all.push({ dayIdx:di, hour:h, minute:m, count:cnt });
      });
    });
    return all.sort((a,b) => b.count - a.count).slice(0, 5);
  })();

  const fmt = (h, m) => `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}`;

  return (
    <div style={{ userSelect:"none", display:"flex", flexDirection:"column" }}>

      {/* ── AI 시간표 인식 확인 모달 ── */}
      {pendingTimetable && (
        <div style={{ position:"fixed", inset:0, zIndex:700, background:"rgba(0,0,0,.65)", display:"flex", alignItems:"center", justifyContent:"center" }}>
          <div style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:18, width:"min(96vw,640px)", maxHeight:"85vh", display:"flex", flexDirection:"column", boxShadow:"0 24px 80px rgba(0,0,0,.5)", overflow:"hidden" }}>
            {/* 모달 헤더 */}
            <div style={{ padding:"20px 22px 14px", borderBottom:`1px solid ${T.border}`, flexShrink:0 }}>
              <div style={{ display:"flex", alignItems:"flex-start", gap:12 }}>
                <span style={{ fontSize:28, lineHeight:1 }}>📚</span>
                <div style={{ flex:1 }}>
                  <h2 style={{ color:T.text, fontSize:16, fontWeight:800, marginBottom:4 }}>AI가 인식한 시간표입니다</h2>
                  <p style={{ color:T.textMuted, fontSize:12, lineHeight:1.6 }}>
                    아래 목록을 확인하고, 잘못 인식된 수업은 <strong style={{ color:T.danger }}>×</strong>로 삭제한 뒤 <strong style={{ color:T.accent }}>적용</strong>을 눌러주세요.<br/>
                    적용하면 해당 시간대가 모든 주의 가능 시간에서 자동으로 제외됩니다.
                  </p>
                </div>
              </div>
            </div>

            {/* 인식된 수업 — 시각적 시간표 그리드 */}
            <div style={{ flex:1, overflowY:"auto", padding:"12px 16px" }}>
              {pendingTimetable.length === 0 ? (
                <div style={{ textAlign:"center", padding:"32px 0", color:T.textMuted, fontSize:13 }}>
                  모든 수업이 삭제되었습니다.<br/>
                  <span style={{ fontSize:11 }}>적용하면 기존 시간표도 초기화됩니다.</span>
                </div>
              ) : (() => {
                // 시간 범위 계산 (수업이 있는 시간대만 표시)
                const minH = Math.max(8, Math.min(...pendingTimetable.map(s => s.startHour)) - 0);
                const maxH = Math.min(24, Math.max(...pendingTimetable.map(s => s.endHour)) + 1);
                const PX_PER_MIN = 1.2; // 1분당 픽셀
                const activeDays = [...new Set(pendingTimetable.map(s => s.dayIdx))].sort();
                const COL_W = 88;
                const TIME_COL = 40;

                return (
                  <div>
                    <p style={{ color:T.textMuted, fontSize:11, marginBottom:10 }}>
                      ✏️ 수업 블록을 클릭하면 삭제됩니다. 수업 후 30분(⏰)은 자동으로 차단됩니다.
                    </p>
                    {/* 그리드 */}
                    <div style={{ display:"flex", border:`1px solid ${T.border}`, borderRadius:10, overflow:"hidden" }}>
                      {/* 시간 레이블 컬럼 */}
                      <div style={{ width:TIME_COL, flexShrink:0, borderRight:`1px solid ${T.border}`, position:"relative", height:(maxH-minH)*60*PX_PER_MIN }}>
                        {Array.from({length:maxH-minH+1},(_,i)=>minH+i).map(h=>(
                          <div key={h} style={{ position:"absolute", top:(h-minH)*60*PX_PER_MIN - 6, width:"100%", textAlign:"center", fontSize:9, color:T.textMuted, fontWeight:700 }}>{h}시</div>
                        ))}
                      </div>
                      {/* 요일 컬럼 */}
                      {activeDays.map(di => (
                        <div key={di} style={{ width:COL_W, flexShrink:0, borderRight:`1px solid ${T.border}`, position:"relative" }}>
                          {/* 요일 헤더 */}
                          <div style={{ textAlign:"center", padding:"5px 0", borderBottom:`1px solid ${T.border}`, fontSize:12, fontWeight:700, color:di>=5?"#ef4444":T.text, background:T.surfaceHover }}>
                            {DAY_LABELS_KR[di]}
                          </div>
                          {/* 시간 배경선 */}
                          <div style={{ position:"relative", height:(maxH-minH)*60*PX_PER_MIN }}>
                            {Array.from({length:maxH-minH},(_,i)=>minH+i).map(h=>(
                              <div key={h} style={{ position:"absolute", top:(h-minH)*60*PX_PER_MIN, width:"100%", borderTop:`1px solid ${T.border}44`, height:60*PX_PER_MIN }} />
                            ))}
                            {/* 수업 블록 */}
                            {pendingTimetable.filter(s=>s.dayIdx===di).map(s => {
                              const topPx  = (s.startHour*60+(s.startMinute||0) - minH*60) * PX_PER_MIN;
                              const durMin = s.endHour*60+(s.endMinute||0) - (s.startHour*60+(s.startMinute||0));
                              const heightPx = durMin * PX_PER_MIN;
                              // 버퍼 표시 (수업 직후 30분)
                              const bufTopPx = topPx + heightPx;
                              const bufEnd   = Math.ceil((s.endHour*60+(s.endMinute||0))/30)*30 + 30;
                              const bufH     = (bufEnd - (s.endHour*60+(s.endMinute||0))) * PX_PER_MIN;
                              return (
                                <div key={s._id}>
                                  {/* 버퍼 블록 */}
                                  {bufTopPx + bufH <= (maxH-minH)*60*PX_PER_MIN && (
                                    <div style={{ position:"absolute", top:bufTopPx, left:2, right:2, height:bufH,
                                      background:`repeating-linear-gradient(45deg,${T.warn}22,${T.warn}22 3px,transparent 3px,transparent 8px)`,
                                      border:`1px dashed ${T.warn}66`, borderRadius:3, display:"flex", alignItems:"center", justifyContent:"center" }}>
                                      <span style={{ fontSize:8, color:T.warn, fontWeight:700 }}>⏰+30분</span>
                                    </div>
                                  )}
                                  {/* 수업 블록 */}
                                  <div onClick={() => setPendingTimetable(prev => prev.filter(x => x._id !== s._id))}
                                    title={`클릭하여 삭제: ${s.subject}`}
                                    style={{ position:"absolute", top:topPx, left:2, right:2, height:heightPx,
                                      background:s._color, border:`2px solid #33333322`, borderRadius:5,
                                      cursor:"pointer", overflow:"hidden", padding:"3px 5px", boxSizing:"border-box",
                                      transition:"opacity .15s" }}
                                    onMouseEnter={e=>e.currentTarget.style.opacity="0.6"}
                                    onMouseLeave={e=>e.currentTarget.style.opacity="1"}>
                                    <div style={{ fontSize:10, fontWeight:800, color:"#222", lineHeight:1.2 }}>{s.subject}</div>
                                    <div style={{ fontSize:9, color:"#555", marginTop:1 }}>
                                      {String(s.startHour).padStart(2,"0")}:{String(s.startMinute||0).padStart(2,"0")}~{String(s.endHour).padStart(2,"0")}:{String(s.endMinute||0).padStart(2,"0")}
                                    </div>
                                    <div style={{ position:"absolute", top:2, right:4, fontSize:13, color:"#c0392b", fontWeight:900, opacity:.6 }}>×</div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* 모달 푸터 */}
            <div style={{ display:"flex", gap:10, padding:"14px 22px", borderTop:`1px solid ${T.border}`, flexShrink:0, alignItems:"center" }}>
              <span style={{ color:T.textMuted, fontSize:11, flex:1 }}>
                총 <strong style={{ color:T.accent }}>{pendingTimetable.length}</strong>개 수업 인식됨
              </span>
              <button onClick={() => setPendingTimetable(null)}
                style={{ padding:"9px 20px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:9, color:T.textSub, fontSize:13, cursor:"pointer", fontFamily:"inherit" }}>
                취소
              </button>
              <button onClick={() => applyPendingTimetable(pendingTimetable)}
                style={{ padding:"9px 28px", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:9, color:"#fff", fontSize:13, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
                ✅ 적용
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 헤더 */}
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:14, flexShrink:0, flexWrap:"wrap", gap:10 }}>
        <div>
          <h1 style={{ color:T.text, fontSize:24, fontWeight:800, marginBottom:4 }}>🗓️ 회의 조율</h1>
          <p style={{ color:T.textSub, fontSize:13 }}>팀원들의 가능 시간이 실시간으로 반영됩니다. 숫자는 가능 인원/전체입니다.</p>
        </div>
        <div style={{ display:"flex", gap:8, flexShrink:0, flexWrap:"wrap", justifyContent:"flex-end" }}>
          <button onClick={() => setWeekStart(prev => { const d = new Date(prev); d.setDate(d.getDate()-7); return d; })}
            style={{ padding:"6px 12px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8, color:T.textSub, fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>← 이전 주</button>
          <button onClick={() => setWeekStart(getMonday(new Date()))}
            style={{ padding:"6px 12px", background:`${T.accent}15`, border:`1px solid ${T.accent}44`, borderRadius:8, color:T.accent, fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>이번 주</button>
          <button onClick={() => setWeekStart(prev => { const d = new Date(prev); d.setDate(d.getDate()+7); return d; })}
            style={{ padding:"6px 12px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8, color:T.textSub, fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>다음 주 →</button>
          {myTimetable.length > 0 && (
            <span style={{ padding:"6px 12px", background:`${T.success}15`, border:`1px solid ${T.success}44`, borderRadius:8, color:T.success, fontSize:11, fontWeight:600 }}>
              📚 시간표 적용됨 ({myTimetable.length}수업) — 설정에서 변경
            </span>
          )}
          <button onClick={openPopup}
            style={{ padding:"6px 18px", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:8, color:"#fff", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
            ✏️ 내 가능 시간 입력
          </button>
        </div>
      </div>

      <div style={{ display:"flex", gap:16, alignItems:"flex-start" }}>
        {/* 메인 그리드 — 30분 단위 통합 현황 (읽기 전용) */}
        <div style={{ flex:1, background:T.card, border:`1px solid ${T.border}`, borderRadius:14, overflow:"hidden" }}>
          {/* 날짜 헤더 */}
          <div style={{ display:"grid", gridTemplateColumns:`52px repeat(7,1fr)`, borderBottom:`1px solid ${T.border}` }}>
            <div style={{ padding:"8px 0", textAlign:"center", fontSize:11, color:T.textMuted, borderRight:`1px solid ${T.border}` }}>시간</div>
            {days.map((d, di) => {
              const isToday = d.toDateString() === new Date().toDateString();
              const isWknd = di >= 5;
              return (
                <div key={di} style={{ padding:"8px 0", textAlign:"center", background:isToday?`${T.accent}15`:"transparent" }}>
                  <div style={{ fontSize:11, fontWeight:700, color:isWknd?"#ef4444":T.text }}>{dayLabels[di]}</div>
                  <div style={{ fontSize:10, color:isToday?T.accent:T.textMuted }}>{d.getMonth()+1}/{d.getDate()}</div>
                </div>
              );
            })}
          </div>
          {/* 30분 슬롯 */}
          <div style={{ overflowY:"auto", maxHeight:"calc(100vh - 340px)" }}>
            {timeSlots.map(({hour:h, minute:m}) => (
              <div key={`${h}_${m}`} style={{ display:"grid", gridTemplateColumns:`52px repeat(7,1fr)`, borderBottom: m===0?`1px solid ${T.border}`:`1px dashed ${T.border}44`, minHeight:22 }}>
                <div style={{ textAlign:"center", fontSize:9, color:T.textMuted, borderRight:`1px solid ${T.border}`, display:"flex", alignItems:"center", justifyContent:"center" }}>
                  {m===0 ? `${h}시` : "·30"}
                </div>
                {days.map((_, di) => {
                  const cnt = countAvail(di, h, m);
                  const isMine = isSlotAvail(myId, di, h, m);
                  const ratio = cnt / maxCount;
                  const bg = isMine
                    ? (ratio>=1?"#10b981":ratio>=0.5?"#34d399":`${T.accent}66`)
                    : (cnt>0?(ratio>=1?"#10b98133":ratio>=0.5?"#34d39933":"#a7f3d033"):"transparent");
                  return (
                    <div key={di} title={`${cnt}/${maxCount}명 가능${isMine?" (나 포함)":""}`}
                      style={{ minHeight:22, borderRight:`1px solid ${T.border}`, background:bg, position:"relative",
                        borderLeft: isMine?`2px solid ${T.accent}`:"none", transition:"background .05s" }}>
                      {cnt>0 && (
                        <span style={{ position:"absolute", inset:0, display:"flex", alignItems:"center", justifyContent:"center", fontSize:8, color:isMine?"#fff":"#065f46", fontWeight:700, opacity:.85 }}>
                          {cnt}/{maxCount}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* 우측 패널 */}
        <div style={{ width:220, flexShrink:0, display:"flex", flexDirection:"column", gap:14 }}>
          <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:"14px" }}>
            <h3 style={{ color:T.text, fontSize:12, fontWeight:700, marginBottom:10 }}>📖 범례</h3>
            {[
              { color:`${T.accent}66`, label:"나만 가능" },
              { color:"#a7f3d033", label:"일부 가능 (타인)" },
              { color:"#34d39933", label:"많이 가능 (타인)" },
              { color:"#10b981", label:"모두 가능" },
            ].map(({color,label}) => (
              <div key={label} style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6 }}>
                <div style={{ width:16, height:16, borderRadius:4, background:color, border:`1px solid ${T.border}` }} />
                <span style={{ color:T.textSub, fontSize:11 }}>{label}</span>
              </div>
            ))}
            <p style={{ color:T.textMuted, fontSize:10, marginTop:8, lineHeight:1.5 }}>
              셀 색상 = 가능 인원 비율<br/>숫자 = 가능/전체 인원
            </p>
          </div>

          <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:"14px" }}>
            <h3 style={{ color:T.text, fontSize:12, fontWeight:700, marginBottom:10 }}>👥 팀원 입력 현황</h3>
            {members.map(m => {
              const avail = meetingData[m.id]?.available || {};
              const hasData = Object.keys(avail).length > 0;
              const isMe = m.id === myId;
              return (
                <div key={m.id} style={{ display:"flex", alignItems:"center", gap:8, marginBottom:7 }}>
                  <div style={{ width:20, height:20, borderRadius:"50%", background:hasData?T.success:T.border2, display:"flex", alignItems:"center", justifyContent:"center", fontSize:9, color:"#fff", fontWeight:700 }}>{m.name[0]}</div>
                  <span style={{ color:T.text, fontSize:11, flex:1 }}>{m.name}{isMe?" (나)":""}</span>
                  <span style={{ fontSize:9, padding:"1px 6px", borderRadius:100, background:hasData?`${T.success}15`:`${T.warn}15`, color:hasData?T.success:T.warn, fontWeight:700 }}>{hasData?"완료":"미입력"}</span>
                </div>
              );
            })}
          </div>

          {bestSlots.length > 0 && (
            <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:"14px" }}>
              <h3 style={{ color:T.text, fontSize:12, fontWeight:700, marginBottom:10 }}>✨ 추천 시간대</h3>
              {bestSlots.map(({dayIdx, hour:h, minute:m, count}, i) => (
                <div key={i} style={{ display:"flex", alignItems:"center", gap:8, marginBottom:7, padding:"6px 8px", background:count>=maxCount?`${T.success}12`:`${T.accent}08`, borderRadius:7, border:`1px solid ${count>=maxCount?T.success:T.accent}33` }}>
                  <span style={{ fontSize:11, fontWeight:700, color:count>=maxCount?T.success:T.accent, minWidth:20 }}>#{i+1}</span>
                  <span style={{ color:T.text, fontSize:11, flex:1 }}>{dayLabels[dayIdx]} {fmt(h,m)}</span>
                  <span style={{ ...SS.t10, color:T.textMuted }}>{count}/{maxCount}명</span>
                </div>
              ))}
            </div>
          )}

          <button onClick={async () => {
            const newData = { ...meetingData, [myId]: { available:{}, timetable:[] } };
            await saveSlots(newData);
            notify("내 가능 시간이 초기화되었습니다.");
          }} style={{ padding:"8px 0", background:"transparent", border:`1px solid ${T.danger}44`, borderRadius:8, color:T.danger, fontSize:11, cursor:"pointer", fontFamily:"inherit", fontWeight:600 }}>
            🗑 내 선택 초기화
          </button>
        </div>
      </div>

      {/* ── 가능 시간 선택 팝업 ── */}
      {showPopup && (
        <div style={{ position:"fixed", inset:0, zIndex:600, background:"rgba(0,0,0,.6)", display:"flex", alignItems:"center", justifyContent:"center" }}>
          <div style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:18, width:"min(96vw,920px)", maxHeight:"90vh", display:"flex", flexDirection:"column", boxShadow:"0 20px 80px rgba(0,0,0,.45)", overflow:"hidden" }}>

            {/* 팝업 헤더 */}
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"16px 20px", borderBottom:`1px solid ${T.border}`, flexShrink:0 }}>
              <div>
                <h2 style={{ color:T.text, fontSize:16, fontWeight:800, marginBottom:3 }}>✏️ 내 가능 시간 입력</h2>
                <p style={{ color:T.textMuted, fontSize:11 }}>셀 클릭으로 선택/해제 · 요일 헤더 클릭 = 요일 전체 · 시간 레이블 클릭 = 해당 시간 행 전체 · 🎓 빗금 = 강의 시간 · 📌 빗금 = 다른 팀 회의 (선택 불가)</p>
              </div>
              <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                {myTimetable.length > 0 && (
                  <span style={{ fontSize:10, color:T.success, fontWeight:600 }}>📚 시간표 {myTimetable.length}수업 적용됨</span>
                )}
                <button onClick={() => setShowPopup(false)}
                  style={{ width:32, height:32, borderRadius:8, background:T.surfaceHover, border:`1px solid ${T.border2}`, color:T.textSub, fontSize:16, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center" }}>×</button>
              </div>
            </div>

            {/* 팝업 주 네비게이션 */}
            <div style={{ display:"flex", alignItems:"center", gap:8, padding:"10px 20px", borderBottom:`1px solid ${T.border}`, flexShrink:0, flexWrap:"wrap" }}>
              <button onClick={() => setPopupWeekStart(prev => { const d = new Date(prev); d.setDate(d.getDate()-7); return d; })}
                style={{ padding:"4px 10px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:7, color:T.textSub, fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>← 이전 주</button>
              <button onClick={() => setPopupWeekStart(getMonday(new Date()))}
                style={{ padding:"4px 10px", background:`${T.accent}15`, border:`1px solid ${T.accent}44`, borderRadius:7, color:T.accent, fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>이번 주</button>
              <button onClick={() => setPopupWeekStart(prev => { const d = new Date(prev); d.setDate(d.getDate()+7); return d; })}
                style={{ padding:"4px 10px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:7, color:T.textSub, fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>다음 주 →</button>
              <span style={{ color:T.textMuted, fontSize:11 }}>
                {popupDays[0].getMonth()+1}/{popupDays[0].getDate()} ~ {popupDays[6].getMonth()+1}/{popupDays[6].getDate()}
              </span>
              {myTimetable.length > 0 && (
                <span style={{ marginLeft:"auto", fontSize:10, padding:"2px 8px", borderRadius:100, background:`${T.success}15`, color:T.success, fontWeight:700 }}>
                  📚 시간표 {myTimetable.length}수업 적용됨
                </span>
              )}
            </div>

            {/* 팝업 그리드 — 클릭/드래그 토글 */}
            <div style={{ flex:1, overflow:"hidden", display:"flex", flexDirection:"column", userSelect:"none" }}
              onMouseUp={handleSlotMouseUp}
              onMouseLeave={handleSlotMouseUp}>
              {/* 날짜 헤더 — 클릭으로 요일 전체 선택/해제 */}
              <div style={{ display:"grid", gridTemplateColumns:`52px repeat(7,1fr)`, borderBottom:`1px solid ${T.border}`, flexShrink:0 }}>
                <div style={{ padding:"8px 0", textAlign:"center", fontSize:10, color:T.textMuted, borderRight:`1px solid ${T.border}` }}>시간</div>
                {popupDays.map((d, di) => {
                  const isToday = d.toDateString() === new Date().toDateString();
                  const isWknd = di >= 5;
                  const availableSlots = timeSlots.filter(({hour:h, minute:m}) => !isBlockedByTimetable(di, h, m));
                  const selectedCount = availableSlots.filter(({hour:h, minute:m}) => !!popupAvail[slotKey(di, h, m, popupDays)]).length;
                  const allSelected = availableSlots.length > 0 && selectedCount === availableSlots.length;
                  return (
                    <div key={di} onClick={() => toggleDayAll(di)}
                      style={{ padding:"6px 4px", textAlign:"center", background:isToday?`${T.accent}15`:"transparent", cursor:"pointer", borderRight:`1px solid ${T.border}` }}
                      onMouseEnter={e => e.currentTarget.style.background = `${T.accent}10`}
                      onMouseLeave={e => e.currentTarget.style.background = isToday?`${T.accent}15`:"transparent"}>
                      <div style={{ fontSize:12, fontWeight:700, color:isWknd?"#ef4444":T.text }}>{dayLabels[di]}</div>
                      <div style={{ fontSize:10, color:isToday?T.accent:T.textMuted }}>{d.getMonth()+1}/{d.getDate()}</div>
                      {selectedCount > 0 && (
                        <div style={{ fontSize:9, color:allSelected?T.success:T.accent, fontWeight:700, marginTop:1 }}>
                          {allSelected ? "✓전체" : `${selectedCount}개`}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {/* 30분 슬롯 — 각 셀 클릭으로 토글 */}
              <div style={{ overflowY:"auto", flex:1 }}>
                {timeSlots.map(({hour:h, minute:m}) => (
                  <div key={`${h}_${m}`} style={{ display:"grid", gridTemplateColumns:`52px repeat(7,1fr)`, borderBottom: m===0?`1px solid ${T.border}`:`1px dashed ${T.border}55`, minHeight:28 }}>
                    {/* 시간 레이블 — 클릭으로 해당 시간 행 전체 선택/해제 */}
                    <div onClick={() => toggleHourAll(h, m)}
                      style={{ textAlign:"center", fontSize:9, color:T.textMuted, borderRight:`1px solid ${T.border}`, display:"flex", alignItems:"center", justifyContent:"center", fontWeight: m===0?700:400, cursor:"pointer" }}
                      onMouseEnter={e => e.currentTarget.style.background = `${T.accent}10`}
                      onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                      {m===0 ? `${h}:00` : ":30"}
                    </div>
                    {popupDays.map((_, di) => {
                      const key = slotKey(di, h, m, popupDays);
                      const isSelected = !!popupAvail[key];
                      // 수업/버퍼 차단 (시간표 기반만)
                      const blockedByClass = myTimetable.some(b => {
                        if (b.dayIdx !== di) return false;
                        const slotMins = h*60+m, slotEnd = slotMins+30;
                        if (b.startHour !== undefined) {
                          const startMins = b.startHour*60+(b.startMinute||0);
                          const endMins   = b.endHour*60+(b.endMinute||0);
                          if (slotMins < endMins && slotEnd > startMins) return true;
                          return false;
                        }
                        return b.hour === h;
                      });
                      const isBuffer = !blockedByClass && myTimetable.some(b => {
                        if (b.dayIdx !== di || b.startHour === undefined) return false;
                        const endMins = b.endHour*60+(b.endMinute||0);
                        return h*60+m === Math.ceil(endMins/30)*30;
                      });
                      // 타 프로젝트 회의 차단 (수업/버퍼와 독립)
                      const isCrossBlocked = !blockedByClass && !isBuffer && crossProjectBlockedSlots.has(key);
                      const blocked = blockedByClass; // 이하 코드 호환용
                      return (
                        <div key={di}
                          onMouseDown={() => handleSlotMouseDown(di, h, m, blocked || isBuffer || isCrossBlocked)}
                          onMouseEnter={e => {
                            handleSlotMouseEnter(di, h, m, blocked || isBuffer || isCrossBlocked);
                            handleSlotMouseEnterDrag(di, h, m, blocked || isBuffer || isCrossBlocked);
                            if(!blocked&&!isBuffer&&!isCrossBlocked&&!isSelected) e.currentTarget.style.background=`${T.accent}44`;
                          }}
                          onMouseLeave={e => { if(!blocked&&!isBuffer&&!isCrossBlocked&&!isSelected) e.currentTarget.style.background="transparent"; }}
                          onMouseUp={handleSlotMouseUp}
                          onClick={() => handleSlotClick(di, h, m, blocked || isBuffer || isCrossBlocked)}
                          title={blocked?"🎓 강의 시간 (선택 불가)":isBuffer?"⏰ 강의 종료 후 여유 시간":isCrossBlocked?"📌 다른 팀 회의 중 (선택 불가)":isSelected?"✅ 클릭으로 해제":"클릭/드래그로 선택"}
                          style={{
                            minHeight:28,
                            borderRight:`1px solid ${T.border}`,
                            cursor: (blocked||isBuffer)?"not-allowed":"cell",
                            position:"relative",
                            transition:"background .04s",
                            userSelect:"none",
                            background: blocked
                              ? `repeating-linear-gradient(45deg,${T.border}88,${T.border}88 3px,transparent 3px,transparent 8px)`
                              : isBuffer
                                ? `repeating-linear-gradient(45deg,${T.warn}33,${T.warn}33 3px,transparent 3px,transparent 8px)`
                                : isCrossBlocked ? `${T.accentSub}22`
                                : isSelected ? `${T.accent}cc` : "transparent",
                            borderLeft: isSelected&&!blocked&&!isBuffer&&!isCrossBlocked?`3px solid ${T.accent}`:"none",
                          }}>
                          {(blocked||isBuffer) && (
                            <span style={{ position:"absolute", inset:0, display:"flex", alignItems:"center", justifyContent:"center", fontSize:7, color:blocked?T.textMuted:T.warn, fontWeight:600, opacity:.8 }}>
                              {blocked?"강의":"+30"}
                            </span>
                          )}
                          {isCrossBlocked && (
                            <span style={{ position:"absolute", inset:0, display:"flex", alignItems:"center", justifyContent:"center", fontSize:7, color:"#6366f1", fontWeight:600, opacity:.9 }}>
                              회의
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {/* 팝업 푸터 */}
            <div style={{ display:"flex", gap:10, padding:"14px 20px", borderTop:`1px solid ${T.border}`, flexShrink:0, alignItems:"center" }}>
              <span style={{ color:T.textMuted, fontSize:11, marginRight:"auto" }}>
                선택된 슬롯: <strong style={{ color:T.accent }}>{Object.keys(popupAvail).length}</strong>개 (30분 단위)
              </span>
              <button onClick={() => setShowPopup(false)}
                style={{ padding:"9px 20px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:9, color:T.textSub, fontSize:13, cursor:"pointer", fontFamily:"inherit" }}>취소</button>
              <button onClick={savePopup}
                style={{ padding:"9px 28px", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:9, color:"#fff", fontSize:13, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
                💾 저장
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
// ─── SETTINGS TAB ────────────────────────────────────────
// 구성원 추가 버튼 (로딩/완료 피드백 포함)
function AddMemberBtn({ T, onAdd }) {
  const [state, setState] = useState("idle"); // idle | loading | done
  const handleClick = async () => {
    if (state !== "idle") return;
    setState("loading");
    try { await onAdd(); setState("done"); setTimeout(() => setState("idle"), 1800); }
    catch { setState("idle"); }
  };
  return (
    <button onClick={handleClick} disabled={state !== "idle"}
      style={{ padding: "5px 12px", background: state === "done" ? `${T.success}25` : `${T.success}15`, border: `1px solid ${T.success}44`, borderRadius: 7, color: T.success, fontSize: 11, fontWeight: 700, cursor: state === "idle" ? "pointer" : "default", fontFamily: "inherit", minWidth: 48, transition: "all .2s" }}>
      {state === "loading" ? "..." : state === "done" ? "✓ 완료" : "추가"}
    </button>
  );
}

// 역할 편집 패널 — 내부 draft 상태로 수정 후 [저장] 버튼으로 반영
function RoleEditPanel({ T, member, BASE_ROLES, onSave, onClose, onAddCustomRole }) {
  const mr = member.memberRoles || {};
  const [draft, setDraft] = useState({
    lead:     mr.lead     || null,
    support1: mr.support1 || null,
    support2: mr.support2 || null,
  });
  const [saving, setSaving] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");

  const pick = (key, val) => setDraft(d => ({ ...d, [key]: val }));

  const handleSave = async () => {
    setSaving(true);
    try { await onSave(draft); }
    finally { setSaving(false); }
  };

  const RoleBtn = ({ roleKey, val }) => (
    <div style={{ marginBottom: 10 }}>
      <label style={{ display:"block", color:T.textMuted, fontSize:10, fontWeight:700, marginBottom:5, textTransform:"uppercase", letterSpacing:.5 }}>
        {roleKey === "lead" ? "🌟 리드 역할" : roleKey === "support1" ? "🤝 서포트1" : "🤝 서포트2"}
      </label>
      <div style={{ display:"flex", flexWrap:"wrap", gap:5 }}>
        <button onClick={() => pick(roleKey, null)}
          style={{ padding:"4px 10px", borderRadius:6, border:`1px solid ${!val ? T.accent : T.border2}`, background:!val?`${T.accent}15`:"transparent", color:!val?T.accent:T.textSub, fontSize:11, cursor:"pointer", fontFamily:"inherit" }}>없음</button>
        {BASE_ROLES.map(r => (
          <button key={r.id} onClick={() => pick(roleKey, r)}
            style={{ padding:"4px 10px", borderRadius:6, border:`1px solid ${val?.name===r.name?r.color:T.border2}`, background:val?.name===r.name?`${r.color}15`:"transparent", color:val?.name===r.name?r.color:T.textSub, fontSize:11, cursor:"pointer", fontFamily:"inherit" }}>
            {r.icon} {r.name}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div style={{ marginTop:12, padding:"14px 16px", background:`${T.accent}08`, border:`1px solid ${T.accent}33`, borderRadius:10 }}>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:12 }}>
        <p style={{ color:T.accent, fontSize:12, fontWeight:700 }}>✏️ {member.name} 역할 편집</p>
        <button onClick={onClose} style={{ background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:14 }}>×</button>
      </div>
      <RoleBtn roleKey="lead"     val={draft.lead} />
      <RoleBtn roleKey="support1" val={draft.support1} />
      <RoleBtn roleKey="support2" val={draft.support2} />
      {/* 커스텀 역할 추가 */}
      {onAddCustomRole && (
        <div style={{ display:"flex", gap:6, marginTop:4, marginBottom:8, padding:"8px 10px", background:T.surface, borderRadius:8 }}>
          <input value={newRoleName} onChange={e=>setNewRoleName(e.target.value)} placeholder="새 역할명 입력 (예: QA·문서화)"
            onKeyDown={e=>{ if(e.key==="Enter"&&newRoleName.trim()){ onAddCustomRole(newRoleName.trim()); setNewRoleName(""); }}}
            style={{ flex:1, padding:"5px 9px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:6, color:T.text, fontSize:11, outline:"none", fontFamily:"inherit" }} />
          <button onClick={()=>{ if(newRoleName.trim()){ onAddCustomRole(newRoleName.trim()); setNewRoleName(""); }}}
            style={{ padding:"5px 10px", background:T.accent, border:"none", borderRadius:6, color:"#fff", fontSize:11, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>추가</button>
        </div>
      )}
      <div style={{ display:"flex", gap:8, marginTop:12 }}>
        <button onClick={onClose}
          style={{ padding:"7px 16px", background:"transparent", border:`1px solid ${T.border2}`, borderRadius:7, color:T.textSub, fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>
          취소
        </button>
        <button onClick={handleSave} disabled={saving}
          style={{ flex:1, padding:"7px 16px", background:saving?T.border2:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:7, color:saving?T.textMuted:"#fff", fontSize:12, fontWeight:700, cursor:saving?"default":"pointer", fontFamily:"inherit" }}>
          {saving ? "저장 중..." : "💾 저장 및 적용"}
        </button>
      </div>
    </div>
  );
}

function SettingsTab({ T, project, isOwner, onUpdateProject, onDeleteProject, onRegenCode, notify, onBack, onAddMember, onRemoveMember, onUpdateMemberRole }) {
  const [name, setName]           = useState(project.name);
  const [topic, setTopic]         = useState(project.topic || "");
  const [startDate, setStartDate] = useState(project.startDate || "");
  const [endDate, setEndDate]     = useState(project.endDate || "");
  const [memo, setMemo]           = useState(project.memo || "");
  const [saving, setSaving]       = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [copied, setCopied]       = useState(false);
  const [regenning, setRegenning] = useState(false);

  // 지도교수 표시명 — 항상 최상단에서 선언 (Rules of Hooks)
  const [advisorDisplayName, setAdvisorDisplayName] = useState("");
  const [advisorDisplayId,   setAdvisorDisplayId]   = useState("");
  useEffect(() => {
    if (!project.advisorAccountId) { setAdvisorDisplayName(""); setAdvisorDisplayId(""); return; }
    supabase.from("accounts").select("name, username").eq("id", project.advisorAccountId).maybeSingle()
      .then(({ data }) => {
        if (data) { setAdvisorDisplayName(data.name || ""); setAdvisorDisplayId(data.username || ""); }
      }).catch(() => {});
  }, [project.advisorAccountId]);

  // 구성원 추가
  const [memberSearch, setMemberSearch] = useState("");
  const [memberResults, setMemberResults] = useState([]);
  const [memberSearching, setMemberSearching] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);

  // 역할 편집
  const [editingRoleId, setEditingRoleId] = useState(null);
  const [customRoleName, setCustomRoleName] = useState("");
  const [customRoles, setCustomRoles] = useState(() => {
    try { return JSON.parse(localStorage.getItem(`custom_roles_${project.id}`) || "[]"); } catch { return []; }
  });
  const saveCustomRole = () => {
    if (!customRoleName.trim()) return;
    const nr = { id: `cr_${Date.now()}`, name: customRoleName.trim(), icon: "⭐", color: "#6366f1" };
    const next = [...customRoles, nr];
    setCustomRoles(next);
    try { localStorage.setItem(`custom_roles_${project.id}`, JSON.stringify(next)); } catch {}
    setCustomRoleName("");
  };
  const ALL_ROLES = [
    { id: "ppt", name: "PPT 제작", icon: "🖥️", color: "#f97316" },
    { id: "present", name: "발표", icon: "🎤", color: "#ec4899" },
    { id: "research", name: "자료조사", icon: "🔍", color: "#3b82f6" },
    { id: "dev", name: "개발/부가가치", icon: "⚙️", color: "#10b981" },
    { id: "plan", name: "기획", icon: "📋", color: "#8b5cf6" },
    { id: "design", name: "디자인", icon: "🎨", color: "#ec4899" },
    ...customRoles,
  ];
  const BASE_ROLES_EDIT = ALL_ROLES;

  const doMemberSearch = async () => {
    if (!memberSearch.trim()) return;
    setMemberSearching(true);
    try {
      const results = await sbSearchAccounts(memberSearch.trim());
      const existing = project.members.map(m => m.accountId).filter(Boolean);
      setMemberResults(results.filter(r => !existing.includes(r.id)));
    } catch { setMemberResults([]); }
    finally { setMemberSearching(false); }
  };

  // 지도교수 지정
  const [advisorInput, setAdvisorInput]   = useState("");
  const [advisorChecking, setAdvisorChecking] = useState(false);
  const [advisorStatus, setAdvisorStatus] = useState(null);
  const [advisorFoundName, setAdvisorFoundName] = useState("");
  const [advisorFoundId,   setAdvisorFoundId]   = useState("");
  const [advisorSaving, setAdvisorSaving] = useState(false);
  const [advisorFolders, setAdvisorFolders] = useState([]);
  const [selectedFolderId, setSelectedFolderId] = useState(null);
  const [advisorCourseName, setAdvisorCourseName] = useState(
    project.meetingSlots?._courseName || ""
  );

  const checkAdvisorAccount = async () => {
    if (!advisorInput.trim()) return;
    setAdvisorChecking(true); setAdvisorStatus(null); setAdvisorFolders([]); setSelectedFolderId(null);
    try {
      const { data: acc } = await supabase.from("accounts").select("id, name, account_type").eq("username", advisorInput.trim()).maybeSingle();
      if (!acc) { setAdvisorStatus("notfound"); return; }
      if (acc.account_type !== "professor") { setAdvisorStatus("notprof"); return; }
      setAdvisorStatus("ok"); setAdvisorFoundName(acc.name); setAdvisorFoundId(acc.id);
      const folders = await sbGetProfFolders(acc.id);
      setAdvisorFolders(folders);
      // 과목명 있으면 매칭
      if (advisorCourseName.trim()) {
        const matched = folders.find(f => f.name === advisorCourseName.trim());
        if (matched) setSelectedFolderId(matched.id);
      }
    } catch { setAdvisorStatus("notfound"); }
    finally { setAdvisorChecking(false); }
  };

  const saveAdvisor = async () => {
    if (advisorStatus !== "ok") return;
    setAdvisorSaving(true);
    try {
      // advisor_account_id 저장 시도
      await onUpdateProject({ advisorAccountId: advisorFoundId });

      // meeting_slots에도 저장 (advisor_account_id 컬럼 없어도 조회 가능하도록)
      const { data: curProj } = await supabase
        .from("projects").select("meeting_slots").eq("id", project.id).single();
      const existing = (curProj?.meeting_slots && typeof curProj.meeting_slots === "object") ? curProj.meeting_slots : {};

      let folderId = selectedFolderId;
      // 과목명으로 폴더 찾거나 생성
      if (advisorCourseName.trim()) {
        const existingFolders = await sbGetProfFolders(advisorFoundId);
        const matched = existingFolders.find(f => f.name === advisorCourseName.trim());
        if (matched) {
          folderId = matched.id;
        } else {
          const newFolder = await sbCreateProfFolder(advisorFoundId, advisorCourseName.trim()).catch(() => null);
          if (newFolder) folderId = newFolder.id;
        }
      }

      const meta = { ...existing, _profAdvisorId: advisorFoundId };
      if (folderId) meta._profFolderId = folderId;
      if (advisorCourseName.trim()) meta._courseName = advisorCourseName.trim();
      await supabase.from("projects").update({ meeting_slots: meta }).eq("id", project.id).catch(() => {});

      if (folderId) await sbAssignProjectToFolder(project.id, folderId).catch(() => {});

      notify(`✅ ${advisorFoundName} 교수님이 지도교수로 지정되었습니다.${folderId ? " 과목 폴더에 자동 배정됩니다." : ""}`);
      setAdvisorInput(""); setAdvisorStatus(null); setAdvisorFolders([]); setSelectedFolderId(null);
    } catch(e) { notify("저장 실패: " + e.message, "err"); }
    finally { setAdvisorSaving(false); }
  };

  const removeAdvisor = async () => {
    try {
      await onUpdateProject({ advisorAccountId: "" });
      // meeting_slots에서도 제거
      const { data: curProj } = await supabase.from("projects").select("meeting_slots").eq("id", project.id).single();
      const existing = (curProj?.meeting_slots && typeof curProj.meeting_slots === "object") ? curProj.meeting_slots : {};
      const { _profAdvisorId: _a, _profFolderId: _f, ...rest } = existing;
      await supabase.from("projects").update({ meeting_slots: rest }).eq("id", project.id).catch(() => {});
      notify("지도교수 지정이 해제되었습니다.");
    } catch(e) { notify("해제 실패: " + e.message, "err"); }
  };

  const handleSave = async () => {
    if (!name.trim()) { notify("프로젝트 이름을 입력해주세요.", "err"); return; }
    setSaving(true); await onUpdateProject({ name: name.trim(), topic, startDate, endDate, memo }); setSaving(false);
  };
  const handleCopy = () => {
    if (!project.inviteCode) return;
    navigator.clipboard.writeText(project.inviteCode).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };

  const field = (label, val, set, type = "text") => (
    <div style={{ marginBottom: 16 }}>
      <label style={{ display: "block", color: T.textSub, fontSize: 11, fontWeight: 700, marginBottom: 6, textTransform: "uppercase", letterSpacing: .5 }}>{label}</label>
      <input type={type} value={val} onChange={e => set(e.target.value)} disabled={!isOwner}
        style={{ width: "100%", padding: "10px 14px", background: isOwner ? T.surfaceHover : T.surface, border: `1px solid ${T.border2}`, borderRadius: 8, color: isOwner ? T.text : T.textSub, fontSize: 13, outline: "none", boxSizing: "border-box", fontFamily: "inherit", cursor: isOwner ? "text" : "not-allowed" }} />
    </div>
  );

  return (
    <div style={{ maxWidth: 640 }}>
      <h1 style={{ color:T.text, fontSize:24, fontWeight:800, marginBottom:4 }}>프로젝트 설정</h1>
      <p style={{ color: T.textSub, fontSize: 13, marginBottom: 32 }}>{isOwner ? "프로젝트 정보를 수정하고, 팀원을 초대하거나 프로젝트를 삭제할 수 있습니다." : "프로젝트 정보를 확인합니다. 수정은 오너만 가능합니다."}</p>
      <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, padding: "22px 24px", marginBottom: 20 }}>
        <h3 style={{ color: T.text, fontSize: 14, fontWeight: 700, marginBottom: 18 }}>📝 기본 정보</h3>
        {field("프로젝트 이름", name, setName)}
        {field("대주제", topic, setTopic)}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          {field("시작일", startDate, setStartDate, "date")}
          {field("종료일", endDate, setEndDate, "date")}
        </div>
        {/* 프로젝트 메모 */}
        <div style={{ marginTop: 14 }}>
          <label style={{ display:"block", color:T.textSub, fontSize:12, fontWeight:600, marginBottom:6 }}>📝 프로젝트 메모</label>
          <textarea value={memo} onChange={e=>setMemo(e.target.value)} disabled={!isOwner}
            placeholder="프로젝트 관련 메모, 주의사항, 교수님 지침 등을 자유롭게 적어두세요..."
            rows={4}
            style={{ width:"100%", padding:"10px 12px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8, color:T.text, fontSize:12, outline:"none", resize:"vertical", fontFamily:"inherit", boxSizing:"border-box" }} />
        </div>
        {isOwner && <button onClick={handleSave} disabled={saving} style={{ padding: "10px 22px", background: `linear-gradient(135deg,${T.accent},${T.accentSub})`, border: "none", borderRadius: 8, color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", marginTop: 4 }}>{saving ? "저장 중..." : "💾 저장"}</button>}
      </div>

      {/* 지도교수 지정 */}
      <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, padding: "22px 24px", marginBottom: 20 }}>
        <h3 style={{ color: T.text, fontSize: 14, fontWeight: 700, marginBottom: 6 }}>👨‍🏫 지도교수</h3>
        <p style={{ color: T.textMuted, fontSize: 12, marginBottom: 14 }}>지도교수로 지정하면 교수님이 로그인 시 이 프로젝트의 진행상황과 기여도를 열람할 수 있습니다.</p>
        {project.advisorAccountId && (
          <div style={{ display:"flex", alignItems:"center", gap:10, padding:"12px 14px", background:`${T.success}08`, border:`1px solid ${T.success}33`, borderRadius:10 }}>
            <span style={{ fontSize:20 }}>👨‍🏫</span>
            <div style={{ flex:1 }}>
              <span style={{ color:T.text, fontSize:13, fontWeight:700 }}>
                {advisorDisplayName || "교수"}님 지정됨
              </span>
              {advisorDisplayId && <div style={{ color:T.textMuted, fontSize:11 }}>@{advisorDisplayId}</div>}
              {project.meetingSlots?._courseName && (
                <div style={{ marginTop:4, display:"flex", alignItems:"center", gap:6 }}>
                  <span style={{ fontSize:10, padding:"2px 8px", borderRadius:100, background:`${T.accent}15`, color:T.accent, fontWeight:700 }}>
                    📚 {project.meetingSlots._courseName}
                  </span>
                  {project.meetingSlots?._profFolderId && (
                    <span style={{ fontSize:10, color:T.textMuted }}>📁 폴더 배정됨</span>
                  )}
                </div>
              )}
            </div>
            {isOwner && (
              <button onClick={removeAdvisor}
                style={{ padding:"5px 12px", background:"transparent", border:`1px solid ${T.danger}44`, borderRadius:7, color:T.danger, fontSize:11, cursor:"pointer", fontFamily:"inherit" }}>
                지정 해제
              </button>
            )}
          </div>
        )}
        {!project.advisorAccountId && isOwner && (
          <div>
            {/* 과목명 입력 */}
            <label style={{ display:"block", color:T.textSub, fontSize:11, fontWeight:700, marginBottom:6, textTransform:"uppercase", letterSpacing:.5 }}>
              과목명 <span style={{ color:T.danger, fontWeight:400 }}>* 띄어쓰기 포함 정확히 입력</span>
            </label>
            <input value={advisorCourseName} onChange={e=>setAdvisorCourseName(e.target.value)}
              placeholder="예: 소프트웨어공학및설계"
              style={{ width:"100%", padding:"10px 14px", background:T.surfaceHover, border:`1px solid ${advisorCourseName.trim()?T.success:T.border2}`, borderRadius:8, color:T.text, fontSize:13, outline:"none", fontFamily:"inherit", boxSizing:"border-box", marginBottom:10 }} />
            <div style={{ display:"flex", gap:7, marginBottom:6 }}>
              <input value={advisorInput} onChange={e=>{setAdvisorInput(e.target.value);setAdvisorStatus(null);}} onKeyDown={e=>e.key==="Enter"&&checkAdvisorAccount()}
                placeholder="교수님의 Workend 아이디"
                style={{ flex:1, padding:"10px 14px", background:T.surfaceHover, border:`1px solid ${advisorStatus==="ok"?T.success:advisorStatus?"#ef4444":T.border2}`, borderRadius:8, color:T.text, fontSize:13, outline:"none", fontFamily:"inherit" }} />
              <button onClick={checkAdvisorAccount} disabled={advisorChecking||!advisorInput.trim()}
                style={{ padding:"10px 14px", background:advisorStatus==="ok"?T.success:T.accent, border:"none", borderRadius:8, color:"#fff", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit", whiteSpace:"nowrap" }}>
                {advisorChecking?"확인 중...":advisorStatus==="ok"?"✓ 확인됨":"확인"}
              </button>
              {advisorStatus==="ok" && (
                <button onClick={saveAdvisor} disabled={advisorSaving}
                  style={{ padding:"10px 16px", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:8, color:"#fff", fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit", whiteSpace:"nowrap" }}>
                  {advisorSaving?"저장 중...":"💾 지정"}
                </button>
              )}
            </div>
            {advisorStatus==="ok" && (
              <>
                <p style={{ color:T.success, fontSize:11, marginBottom: advisorFolders.length > 0 ? 8 : 0 }}>✅ {advisorFoundName} 교수님 계정을 확인했습니다.</p>
                {advisorFolders.length > 0 && (
                  <div style={{ padding:"10px 12px", background:`${T.success}06`, border:`1px solid ${T.success}22`, borderRadius:8, marginBottom:8 }}>
                    <p style={{ color:T.text, fontSize:11, fontWeight:700, marginBottom:6 }}>📁 과목 폴더 선택 (선택사항)</p>
                    <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                      <button onClick={()=>setSelectedFolderId(null)}
                        style={{ padding:"4px 10px", borderRadius:6, border:`1.5px solid ${!selectedFolderId?T.accent:T.border2}`, background:!selectedFolderId?`${T.accent}15`:"transparent", color:!selectedFolderId?T.accent:T.textSub, fontSize:10, fontWeight:!selectedFolderId?700:400, cursor:"pointer", fontFamily:"inherit" }}>
                        미분류
                      </button>
                      {advisorFolders.map(f => (
                        <button key={f.id} onClick={()=>setSelectedFolderId(f.id)}
                          style={{ padding:"4px 10px", borderRadius:6, border:`1.5px solid ${selectedFolderId===f.id?T.accent:T.border2}`, background:selectedFolderId===f.id?`${T.accent}15`:"transparent", color:selectedFolderId===f.id?T.accent:T.text, fontSize:10, fontWeight:selectedFolderId===f.id?700:400, cursor:"pointer", fontFamily:"inherit" }}>
                          📁 {f.name} {selectedFolderId===f.id?"✓":""}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
            {advisorStatus==="notfound" && <p style={{ color:"#ef4444", fontSize:11 }}>⚠ 존재하지 않는 아이디입니다.</p>}
            {advisorStatus==="notprof" && <p style={{ color:"#ef4444", fontSize:11 }}>⚠ 교수 계정이 아닙니다.</p>}
          </div>
        )}
        {!project.advisorAccountId && !isOwner && (
          <p style={{ color:T.textMuted, fontSize:12 }}>지정된 지도교수가 없습니다.</p>
        )}
      </div>

      <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, padding: "22px 24px", marginBottom: 20 }}>
        <h3 style={{ color: T.text, fontSize: 14, fontWeight: 700, marginBottom: 6 }}>🔗 팀원 초대</h3>
        <p style={{ color: T.textMuted, fontSize: 12, marginBottom: 16 }}>이 코드를 팀원에게 공유하세요.</p>
        <div style={{ display:"flex", alignItems:"center", gap: 10 }}>
          <div style={{ flex: 1, padding: "14px 20px", background: `${T.accent}10`, border: `2px dashed ${T.accent}55`, borderRadius: 10, textAlign: "center" }}>
            <span style={{ color: T.accent, fontSize: 28, fontWeight: 900, letterSpacing: 8, fontFamily: "monospace" }}>{project.inviteCode || "------"}</span>
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap: 7 }}>
            <button onClick={handleCopy} style={{ padding: "8px 16px", background: copied ? T.success : T.accent, border: "none", borderRadius: 8, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>{copied ? "✓ 복사됨" : "📋 복사"}</button>
            {isOwner && <button onClick={async () => { setRegenning(true); await onRegenCode(); setRegenning(false); }} disabled={regenning} style={{ padding: "8px 16px", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 8, color: T.textSub, fontSize: 12, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>{regenning ? "..." : "🔄 재발급"}</button>}
          </div>
        </div>
      </div>

      {/* 구성원 관리 */}
      <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, padding: "22px 24px", marginBottom: 20 }}>
        <h3 style={{ color: T.text, fontSize: 14, fontWeight: 700, marginBottom: 16 }}>👥 구성원 ({project.members.length}명)</h3>

        {/* 팀장 전용: 구성원 추가 */}
        {isOwner && onAddMember && (
          <div style={{ marginBottom: 16, padding: "14px", background: `${T.accent}06`, border: `1px solid ${T.accent}22`, borderRadius: 10 }}>
            <p style={{ color: T.textSub, fontSize: 12, fontWeight: 700, marginBottom: 8 }}>➕ 구성원 추가 (학번·이름·아이디 검색)</p>
            <div style={{ display: "flex", gap: 7, marginBottom: 8 }}>
              <input value={memberSearch} onChange={e => setMemberSearch(e.target.value)} onKeyDown={e => e.key === "Enter" && doMemberSearch()}
                placeholder="이름, 학번, 아이디 입력 후 Enter"
                style={{ flex: 1, padding: "8px 12px", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 8, color: T.text, fontSize: 12, outline: "none", fontFamily: "inherit" }} />
              <button onClick={doMemberSearch} disabled={memberSearching}
                style={{ padding: "8px 14px", background: T.accent, border: "none", borderRadius: 8, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                {memberSearching ? "검색 중..." : "🔍 검색"}
              </button>
            </div>
            {memberResults.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {memberResults.map(r => (
                  <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", background: T.surface, borderRadius: 8, border: `1px solid ${T.border}` }}>
                    <div style={{ width: 26, height: 26, borderRadius: "50%", background: T.accent, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 11, fontWeight: 700 }}>{r.name[0]}</div>
                    <div style={{ flex: 1 }}>
                      <span style={{ color: T.text, fontSize: 12, fontWeight: 700 }}>{r.name}</span>
                      {r.student_id && <span style={{ color: T.textMuted, fontSize: 10, marginLeft: 6 }}>학번: {r.student_id}</span>}
                      {(r.school || r.department) && <div style={{ color: T.textMuted, fontSize: 10 }}>{[r.school, r.department].filter(Boolean).join(" · ")}</div>}
                      {r.email && <div style={{ color: T.textMuted, fontSize: 10 }}>✉ {r.email}</div>}
                    </div>
                    <AddMemberBtn T={T} onAdd={async () => {
                      if (onAddMember) {
                        await onAddMember(r);
                        setMemberResults([]);
                        setMemberSearch("");
                      }
                    }} />
                  </div>
                ))}
              </div>
            )}
            {memberSearch && !memberSearching && memberResults.length === 0 && (
              <p style={{ color: T.textMuted, fontSize: 11 }}>검색 결과가 없습니다. (가입된 계정만 검색 가능)</p>
            )}
          </div>
        )}

        <div style={{ display:"flex", flexDirection:"column", gap: 8 }}>
          {project.members.map((m, idx) => {
            const avatarColor = `hsl(${(idx * 57 + 200) % 360}, 60%, 52%)`;
            const mr = m.memberRoles || {};
            const roleChips = [
              mr.lead     ? { label: mr.lead.name,     icon: mr.lead.icon,     color: mr.lead.color,     tag: "리드" } : null,
              mr.support1 ? { label: mr.support1.name, icon: mr.support1.icon, color: mr.support1.color, tag: "서포트" } : null,
              mr.support2 ? { label: mr.support2.name, icon: mr.support2.icon, color: mr.support2.color, tag: "서포트" } : null,
            ].filter(Boolean);
            const isMe = m.role === "owner";
            return (
              <div key={m.id} style={{ display:"flex", alignItems:"center", gap: 10, padding: "12px 14px", background: T.surfaceHover, borderRadius: 10, border: `1px solid ${T.border}` }}>
                <div style={{ width: 32, height: 32, borderRadius: "50%", background: avatarColor, flexShrink: 0, display:"flex", alignItems:"center", justifyContent: "center", color: "#fff", fontSize: 13, fontWeight: 700 }}>{m.name[0]}</div>
                <div style={{ flex:1, minWidth:0 }}>
                  <span style={{ color:T.text, fontSize:13, ...SS.w700 }}>{m.name}</span>
                  {roleChips.length > 0 && (
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 4 }}>
                      {roleChips.map((rc, i) => (
                        <span key={i} style={{ fontSize: 10, padding: "2px 7px", borderRadius: 100, fontWeight: 700, background: `${rc.color || T.accent}20`, color: rc.color || T.accent, border: `1px solid ${rc.color || T.accent}44` }}>
                          {rc.icon} {rc.tag === "리드" ? "★ " : ""}{rc.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 100, fontWeight: 700, flexShrink: 0, background: m.accountId ? `${T.success}15` : `${T.warn}15`, color: m.accountId ? T.success : T.warn }}>{m.accountId ? "✓ 가입됨" : "미가입"}</span>
                <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 100, fontWeight: 700, flexShrink: 0, background: isMe ? `${T.accent}15` : T.border, color: isMe ? T.accent : T.textSub }}>{isMe ? "오너" : "멤버"}</span>
                {/* 팀장 전용: 역할 편집 (자신 포함) + 구성원 삭제 (자신 제외) */}
                {isOwner && (
                  <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                    {onUpdateMemberRole && (
                      <button onClick={() => setEditingRoleId(editingRoleId === m.id ? null : m.id)}
                        style={{ padding: "4px 8px", background: editingRoleId === m.id ? `${T.accent}15` : T.surface, border: `1px solid ${editingRoleId === m.id ? T.accent : T.border2}`, borderRadius: 6, color: editingRoleId === m.id ? T.accent : T.textSub, fontSize: 10, cursor: "pointer", fontFamily: "inherit" }}>
                        ✏️ 역할
                      </button>
                    )}
                    {onRemoveMember && !isMe && (
                      confirmRemoveId === m.id ? (
                        <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                          <span style={{ fontSize: 9, color: T.danger, whiteSpace: "nowrap" }}>삭제 확인?</span>
                          <button onClick={async () => {
                            setConfirmRemoveId("loading_" + m.id);
                            await onRemoveMember(m);
                            setConfirmRemoveId(null);
                          }}
                            style={{ padding: "4px 10px", background: T.danger, border: "none", borderRadius: 6, color: "#fff", fontSize: 10, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                            삭제
                          </button>
                          <button onClick={() => setConfirmRemoveId(null)}
                            style={{ padding: "4px 8px", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 6, color: T.textSub, fontSize: 10, cursor: "pointer", fontFamily: "inherit" }}>
                            취소
                          </button>
                        </div>
                      ) : confirmRemoveId === "loading_" + m.id ? (
                        <span style={{ fontSize: 10, color: T.textMuted }}>삭제 중...</span>
                      ) : (
                        <button onClick={() => setConfirmRemoveId(m.id)}
                          style={{ padding: "4px 8px", background: "transparent", border: `1px solid ${T.danger}55`, borderRadius: 6, color: T.danger, fontSize: 10, cursor: "pointer", fontFamily: "inherit" }}>
                          🗑 삭제
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 역할 편집 패널 — RoleEditPanel 컴포넌트로 분리 (Hooks 규칙 준수) */}
        {editingRoleId && (() => {
          const member = project.members.find(m => m.id === editingRoleId);
          if (!member) return null;
          return (
            <RoleEditPanel key={editingRoleId} T={T} member={member} BASE_ROLES={BASE_ROLES_EDIT}
              onAddCustomRole={(name) => {
                const nr = { id: `cr_${Date.now()}`, name, icon: "⭐", color: "#6366f1" };
                const next = [...customRoles, nr];
                setCustomRoles(next);
                try { localStorage.setItem(`custom_roles_${project.id}`, JSON.stringify(next)); } catch {}
              }}
              onSave={async (draftRoles) => {
                // draftRoles 전체를 배치로 한 번에 저장
                if (onUpdateMemberRole) await onUpdateMemberRole(member, draftRoles, null);
                setEditingRoleId(null);
              }}
              onClose={() => setEditingRoleId(null)} />
          );
        })()}
      </div>

      {isOwner && (
        <div style={{ background: `${T.danger}08`, border: `1px solid ${T.danger}33`, borderRadius: 14, padding: "22px 24px" }}>
          <h3 style={{ color: T.danger, fontSize: 14, fontWeight: 700, marginBottom: 8 }}>⚠️ 위험 구역</h3>
          <p style={{ color: T.textMuted, fontSize: 12, marginBottom: 16 }}>프로젝트를 삭제하면 모든 데이터가 영구 삭제됩니다.</p>
          {!confirmDel ? (
            <button aria-label="프로젝트 삭제" onClick={() => setConfirmDel(true)} style={{ padding: "9px 20px", background: "transparent", border: `1px solid ${T.danger}`, borderRadius: 8, color: T.danger, fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>🗑️ 프로젝트 삭제</button>
          ) : (
            <div style={{ display:"flex", alignItems:"center", gap: 10, padding: "14px 16px", background: `${T.danger}12`, borderRadius: 10, border: `1px solid ${T.danger}44` }}>
              <span style={{ color: T.danger, fontSize: 13, fontWeight: 600, flex: 1 }}>정말로 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.</span>
              <button onClick={async () => { await onDeleteProject(); onBack(); }} style={{ padding: "8px 18px", background: T.danger, border: "none", borderRadius: 7, color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>삭제 확인</button>
              <button onClick={() => setConfirmDel(false)} style={{ padding: "8px 14px", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 7, color: T.textSub, fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>취소</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── 기여도 테이블 헬퍼 컴포넌트 ─────────────────────────────────────
function ContribTableHeader({ T, cols }) {
  return (
    <thead>
      <tr style={{ borderBottom:`2px solid ${T.border}` }}>
        {cols.map(h => (
          <th key={h} style={{ padding:"7px 10px", color:T.textMuted, fontWeight:700, textAlign:"left", whiteSpace:"nowrap", fontSize:12 }}>{h}</th>
        ))}
      </tr>
    </thead>
  );
}

function ContribMemberRow({ T, s, i, cols }) {
  const mr = s.member.memberRoles || {};
  const roleLabel = mr.lead?.name || (mr.support1?.name ? "서포트" : "—");
  return (
    <tr style={{ borderBottom:`1px solid ${T.border}`, background:i%2===0?"transparent":`${T.border}22` }}>
      <td style={{ padding:"9px 10px" }}>
        <div style={{ display:"flex", alignItems:"center", gap:7 }}>
          <div style={SS.avatar(s.avatarColor, 22)}>{s.member.name[0]}</div>
          <span style={{ color:T.text, fontWeight:600, fontSize:12 }}>{s.member.name}</span>
        </div>
      </td>
      {cols.includes("역할") && <td style={{ padding:"9px 10px" }}><span style={SS.pill_badge(`${T.accent}12`,T.accent)}>{roleLabel}</span></td>}
      {cols.includes("담당")  && <td style={{ padding:"9px 10px", color:T.textSub, fontSize:12 }}>{s.total}</td>}
      {cols.includes("완료율") && (
        <td style={{ padding:"9px 10px" }}>
          <span style={{ padding:"2px 7px", borderRadius:100, fontSize:11, fontWeight:700, background:pctBg(s.completionRate,T), color:pctColor(s.completionRate,T) }}>{s.completionRate}%</span>
        </td>
      )}
      <td style={{ padding:"9px 10px", color:T.accent, fontWeight:700, fontSize:12 }}>{s.activityScore}</td>
      <td style={{ padding:"9px 10px", color:T.accent, fontWeight:700, fontSize:12 }}>{s.scheduleScore}</td>
      <td style={{ padding:"9px 10px", color:T.accent, fontWeight:700, fontSize:12 }}>{s.communicationScore}</td>
      <td style={{ padding:"9px 10px", color:T.accent, fontWeight:700, fontSize:12 }}>{s.qualityScore}</td>
      <td style={{ padding:"9px 10px" }}>
        <span style={{ padding:"2px 9px", borderRadius:100, fontSize:13, fontWeight:900, background:`${T.accent}15`, color:T.accent }}>{s.totalScore}</span>
      </td>
      {cols.includes("기한초과") && <td style={{ padding:"9px 10px", color:s.overdue>0?T.danger:T.textMuted, fontWeight:s.overdue>0?700:400, fontSize:12 }}>{s.overdue}</td>}
      {cols.includes("재작업")  && <td style={{ padding:"9px 10px", color:s.totalRework>0?T.warn:T.textMuted, fontSize:12 }}>{s.totalRework}</td>}
      {cols.includes("댓글")    && <td style={{ padding:"9px 10px", color:T.textSub, fontSize:12 }}>{s.commentCount}</td>}
      {cols.includes("파일")    && <td style={{ padding:"9px 10px", color:T.textSub, fontSize:12 }}>{s.fileCount}</td>}
    </tr>
  );
}

// 점수 게이지 카드 (기여도 탭에서 반복)
function ScoreGaugeCard({ T, label, value, maxValue, desc }) {
  return (
    <div style={{ background:T.surfaceHover, borderRadius:10, padding:"12px 14px", border:`1px solid ${T.border}` }}>
      <div style={{ ...SS.t11, color:T.textMuted, marginBottom:5 }}>{label}</div>
      <div style={{ fontSize:22, fontWeight:900, color:T.accent, marginBottom:4 }}>{value}</div>
      <div style={{ background:T.border, borderRadius:100, height:4, overflow:"hidden", marginBottom:5 }}>
        <div style={{ width:`${Math.min(100, value/(maxValue*0.4)*100)}%`, height:"100%", background:`linear-gradient(90deg,${T.accent},${T.accentSub})`, borderRadius:100 }} />
      </div>
      <div style={{ ...SS.t10, color:T.textMuted }}>{desc}</div>
    </div>
  );
}

// 섹션 헤더 (h2 패턴 반복)
function SectionHeader({ T, title, sub, size=15 }) {
  return (
    <div style={{ marginBottom: sub ? 6 : 14 }}>
      <h2 style={{ color:T.text, fontSize:size, fontWeight:800, marginBottom:sub?4:0 }}>{title}</h2>
      {sub && <p style={{ color:T.textMuted, fontSize:11 }}>{sub}</p>}
    </div>
  );
}

// 팀원 아바타 + 이름 인라인
function MemberChip({ T, member, avatarColor, size=22, showStudentId=false }) {
  return (
    <div style={{ display:"flex", alignItems:"center", gap:7 }}>
      <div style={SS.avatar(avatarColor||`hsl(${(member.name.charCodeAt(0)*37)%360},55%,52%)`, size)}>
        {member.name[0]}
      </div>
      <div>
        <span style={{ color:T.text, fontWeight:600, fontSize:size*0.55 }}>{member.name}</span>
        {showStudentId && member.student_id && (
          <span style={{ ...SS.t10, color:T.textMuted, marginLeft:5 }}>{member.student_id}</span>
        )}
      </div>
    </div>
  );
}

// ─── 기여도 계산 상수 ────────────────────────────────────────────
const WEIGHT_VALS = { 핵심: 1.4, 주요: 1.2, 보조: 0.8, 단순: 0.6 };
const LEAD_TOTAL_WEIGHT    = 0.8; // 리드 그룹 전체 가중치 합
const SUPPORT_TOTAL_WEIGHT = 0.2; // 서포트 그룹 전체 가중치 합

// 멤버 배열에서 리드/서포트 역할 가중치를 PDF 스펙대로 계산
// 리드는 무조건 0.8을 리드 담당자 수로 나눔, 서포트는 0.2를 서포트 담당자 수로 나눔
function calcRoleWeights(members) {
  const leads    = members.filter(m => !!(m.memberRoles?.lead));
  const supports = members.filter(m => !!(m.memberRoles?.support1 || m.memberRoles?.support2));
  const weights = {};
  members.forEach(m => {
    const isLead    = leads.some(l => l.id === m.id);
    const isSupport = supports.some(s => s.id === m.id);
    if (isLead && leads.length > 0) {
      weights[m.id] = LEAD_TOTAL_WEIGHT / leads.length;
    } else if (isSupport && supports.length > 0) {
      weights[m.id] = SUPPORT_TOTAL_WEIGHT / supports.length;
    } else {
      // 역할 미배정 — 균등 분배
      const unassigned = members.filter(mm => !leads.some(l=>l.id===mm.id) && !supports.some(s=>s.id===mm.id));
      weights[m.id] = unassigned.length > 0 ? 1.0 / unassigned.length : 1.0;
    }
  });
  return weights;
}

function calcContribStats(project) {
  const today = new Date().toISOString().slice(0, 10);
  const totalAll = project.procedures.reduce((s, p) => s + p.tasks.length, 0);
  const roleWeights = calcRoleWeights(project.members);

  return project.members.map((m, idx) => {
    const roleW = roleWeights[m.id] ?? 1.0;
    const allTasks = project.procedures.flatMap(p => p.tasks.filter(t => t.memberId === m.id));
    const total = allTasks.length;
    const done  = allTasks.filter(t => t.status === "done").length;
    const doing = allTasks.filter(t => t.status === "doing").length;
    const overdue = allTasks.filter(t => t.status !== "done" && t.deadline && t.deadline < today).length;

    // ─── 1. 활동 점수 (완료 작업 × 중요도 × 역할 가중치) ──────────────
    let activityRaw = 0;
    allTasks.forEach(t => {
      const taskW = WEIGHT_VALS[t.weight] || WEIGHT_VALS["보조"];
      const sv = t.status === "done" ? 1 : t.status === "doing" ? 0.5 : 0;
      const citBonus = 1 + (t.citations?.length || 0) * 0.1;
      activityRaw += taskW * sv * roleW * citBonus;
    });
    const activityScore = Math.round(activityRaw * 10) / 10;

    // ─── 2. 마감 준수율 (기한 내 완료 비율 × 10점 만점) ──────────────
    const withDeadline = allTasks.filter(t => t.deadline);
    const overdueOfDeadline = withDeadline.filter(t => t.status !== "done" && t.deadline < today).length;
    const onTimeRate = withDeadline.length > 0
      ? Math.max(0, (withDeadline.length - overdueOfDeadline) / withDeadline.length) : 1;
    const scheduleScore = Math.round(onTimeRate * 10 * 10) / 10;
    const deadlineGaps = allTasks
      .filter(t => t.status === "done" && t.deadline)
      .map(t => ({ title: t.title, gap: Math.ceil((new Date(t.deadline) - new Date(today)) / 86400000) }));

    // ─── 3. 소통 점수 (피드백 채택×2 + 댓글×0.5 + 지원 완료×1.5) ───────
    const allProjectComments = project.procedures.flatMap(p => p.tasks).flatMap(t => t.comments || []);
    const myComments = allProjectComments.filter(c => c.author === m.name);
    const adoptedCount  = myComments.filter(c => c.adopted).length;
    const commentCount  = myComments.length;
    const helpDoneCount = project.procedures.flatMap(p => p.tasks)
      .filter(t => (t.helpers || []).some(h => h.memberId === m.id && h.done)).length;
    const communicationScore = Math.round((adoptedCount * 2 + commentCount * 0.5 + helpDoneCount * 1.5) * 10) / 10;

    // ─── 4. 전문성 점수 (절차 가중치 × 작업 가중치 ÷ (1+재작업)) ────────
    const totalProcWeight = project.procedures.reduce((s, proc) => s + (proc.weight || 1), 0) || 1;
    let expertiseRaw = 0;
    allTasks.forEach(t => {
      const proc = project.procedures.find(p => p.id === t.procedureId);
      const procW = proc ? (proc.weight || 1) / totalProcWeight : 1 / (project.procedures.length || 1);
      const taskCount = proc ? proc.tasks.length || 1 : 1;
      const indivProcTaskW = procW / taskCount;
      const taskW = WEIGHT_VALS[t.weight] || WEIGHT_VALS["보조"];
      const rework = t.reworkCount || 0;
      const combined = indivProcTaskW * taskW;
      const diffScore = combined >= 0.75 ? 1.0 : combined >= 0.5 ? 0.75 : combined >= 0.25 ? 0.5 : 0.25;
      expertiseRaw += (t.status === "done" ? diffScore : 0) / (1 + rework);
    });
    const qualityScore = Math.round(expertiseRaw * 10) / 10;

    // ─── 5. 품질 점수 = Σ[1/(1+재작업)] + 채택된 피드백 수 ───────────
    let workQualityRaw = adoptedCount; // 채택된 피드백 수
    allTasks.forEach(t => {
      const rework = t.reworkCount || 0;
      if (t.status === "done") workQualityRaw += 1 / (1 + rework);
    });
    const workQualityScore = Math.round(workQualityRaw * 10) / 10;

    // 재작업된 작업 목록 (기여도 상세 표시용)
    const reworkedTasks = allTasks
      .filter(t => (t.reworkCount || 0) > 0)
      .map(t => ({ title: t.title, count: t.reworkCount }));

    // ── 종합 점수 (5개 항목 합산)
    const totalScore = Math.round((activityScore + scheduleScore + communicationScore + qualityScore + workQualityScore) * 10) / 10;

    const fileCount  = allTasks.reduce((s, t) => s + (t.files || []).length, 0);
    const shareRate  = totalAll ? Math.round(total / totalAll * 100) : 0;
    const completionRate = total ? Math.round(done / total * 100) : 0;
    const avgWeight  = total > 0
      ? allTasks.reduce((s, t) => s + (WEIGHT_VALS[t.weight] || WEIGHT_VALS["보조"]), 0) / total : 0;
    const totalRework = allTasks.reduce((s, t) => s + (t.reworkCount || 0), 0);
    const avatarColor = `hsl(${(idx * 57 + 200) % 360}, 60%, 52%)`;

    return {
      member: m, total, done, doing, overdue, commentCount, fileCount,
      completionRate, shareRate, activityScore, scheduleScore, communicationScore,
      qualityScore, workQualityScore, totalScore, onTimeRate: Math.round(onTimeRate * 100),
      adoptedCount, helpDoneCount, avgWeight, totalRework, deadlineGaps,
      reworkedTasks, avatarColor, roleW,
    };
  });
}
// 학생용: 규칙 기반 개선 제안 메시지
function genAutoFeedback(s) {
  const msgs = [];
  if (s.total > 0 && s.avgWeight < WEIGHT_VALS["보조"])
    msgs.push({ icon: "💡", text: "주로 단순 업무를 담당하고 있어요. 더 핵심적인 역할에 도전해보는 건 어떨까요?" });
  if (s.overdue > 0)
    msgs.push({ icon: "⏰", text: `기한이 지난 미완료 작업이 ${s.overdue}건 있어요. 일정 점수에 영향을 줍니다.` });
  if (s.onTimeRate < 70 && s.total > 0)
    msgs.push({ icon: "📅", text: `마감 준수율이 ${s.onTimeRate}%예요. 일정 관리에 더 신경 써보세요.` });
  if (s.communicationScore < 1 && s.total > 0)
    msgs.push({ icon: "💬", text: "아직 피드백이나 댓글 활동이 적어요. 팀원과 소통을 늘려보세요!" });
  if (s.adoptedCount > 0)
    msgs.push({ icon: "✅", text: `피드백이 ${s.adoptedCount}번 채택됐어요. 팀에 좋은 기여를 하고 있어요!` });
  if (s.totalRework > 2)
    msgs.push({ icon: "🔄", text: `재작업 횟수가 ${s.totalRework}번이에요. 작업 전 꼼꼼한 확인이 도움됩니다.` });
  if (s.completionRate === 100 && s.total > 0)
    msgs.push({ icon: "🏆", text: "담당 작업을 모두 완료했어요! 훌륭합니다!" });
  return msgs;
}

// 교수용: 객관적 활동 분석 (개인 조언 아닌 현황 분석)
function genProfessorAnalysis(s, allStats) {
  const items = [];
  const rank = [...allStats].sort((a,b)=>b.totalScore-a.totalScore).findIndex(x=>x.member.id===s.member.id) + 1;

  // 참여 수준
  if (s.total === 0)
    items.push({ level:"warn", text:"담당 작업이 없습니다. 역할 배정이 필요할 수 있습니다." });
  else if (s.completionRate === 100)
    items.push({ level:"good", text:`담당 작업 ${s.total}개를 모두 완료했습니다.` });
  else
    items.push({ level: s.completionRate>=50?"ok":"warn", text:`담당 작업 ${s.total}개 중 ${s.done}개 완료 (${s.completionRate}%).` });

  // 업무 부담 수준
  if (s.total > 0) {
    if (s.avgWeight >= WEIGHT_VALS["주요"])
      items.push({ level:"good", text:`주요 이상 비중의 업무를 주로 담당했습니다 (평균 가중치 ${s.avgWeight.toFixed(1)}).` });
    else if (s.avgWeight <= WEIGHT_VALS["단순"])
      items.push({ level:"warn", text:`주로 단순/보조 업무를 담당했습니다 (평균 가중치 ${s.avgWeight.toFixed(1)}). 핵심 업무 참여 여부를 확인해보세요.` });
  }

  // 일정 준수
  if (s.overdue > 0)
    items.push({ level:"warn", text:`기한 초과 미완료 작업이 ${s.overdue}건 있습니다. 일정 관리 상태를 점검하세요.` });
  else if (s.onTimeRate >= 100 && s.total > 0)
    items.push({ level:"good", text:"마감 기한을 모두 준수했습니다." });
  else if (s.onTimeRate < 60 && s.total > 0)
    items.push({ level:"warn", text:`마감 준수율 ${s.onTimeRate}%로 저조합니다.` });

  // 재작업
  if (s.totalRework > 2)
    items.push({ level:"warn", text:`완료 처리 후 재작업이 ${s.totalRework}회 발생했습니다. 작업 품질을 확인해보세요.` });

  // 팀 내 소통
  if (s.communicationScore === 0 && s.total > 0)
    items.push({ level:"warn", text:"댓글 및 피드백 활동이 없습니다. 팀 내 소통 참여 여부를 확인하세요." });
  else if (s.adoptedCount > 0)
    items.push({ level:"good", text:`피드백 ${s.adoptedCount}건이 팀원에게 채택되었습니다.` });

  return items;
}

// ─── CONTRIBUTION TAB ────────────────────────────────────
function ContributionTab({ T, project, isOwner, onUpdateProject, notify }) {
  const stats = useMemo(() => calcContribStats(project), [project]);
  const maxTotal = useMemo(() => Math.max(...stats.map(s => s.totalScore), 1), [stats]);
  // 팀 평균 계산
  const teamAvg = useMemo(() => {
    if (!stats.length) return {};
    const keys = ["activityScore","scheduleScore","communicationScore","qualityScore","workQualityScore","totalScore"];
    const avg = {};
    keys.forEach(k => { avg[k] = Math.round(stats.reduce((s,m) => s + (m[k]||0), 0) / stats.length * 10) / 10; });
    return avg;
  }, [stats]);
  const [genLoading, setGenLoading] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [expandedId, setExpandedId] = useState(null);

  const shareUrl = project.shareToken
    ? `${window.location.origin}${window.location.pathname}?shareToken=${project.shareToken}`
    : null;
  const handleGenShare = async () => {
    setGenLoading(true);
    try {
      const token = genInviteCode() + genInviteCode();
      await onUpdateProject({ shareToken: token });
      notify("교수 공유 링크가 생성되었습니다.");
    } catch(e) { notify("링크 생성 실패: " + e.message, "err"); }
    finally { setGenLoading(false); }
  };
  const handleCopyShare = () => {
    if (!shareUrl) return;
    navigator.clipboard.writeText(shareUrl).then(() => {
      setCopiedShare(true); setTimeout(() => setCopiedShare(false), 2500);
    });
  };

  const subScoreColor = (v, max) => v >= max * 0.7 ? T.success : v >= max * 0.35 ? T.warn : T.danger;

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ color:T.text, fontSize:24, fontWeight:800, marginBottom:4 }}>📊 기여도 현황</h1>
        <p style={{ color:T.textSub, fontSize:13 }}>활동 · 일정 · 소통 · 전문성 4개 영역을 종합한 기여도 점수입니다.</p>
      </div>

      {/* 공식 안내 */}
      <div style={{ background: `${T.accent}08`, border: `1px solid ${T.accent}22`, borderRadius: 12, padding: "12px 18px", marginBottom: 20 }}>
        <p style={{ color: T.accent, fontSize: 11, fontWeight: 700, marginBottom: 4 }}>📐 점수 공식</p>
        <p style={{ color: T.textSub, fontSize: 11, lineHeight: 1.7 }}>
          <strong>종합 점수</strong> = 활동 점수 + 일정 점수 + 소통 점수 + 전문성 점수<br/>
          · <strong>활동</strong>: 업무 중요도(핵심1.4/주요1.2/보조0.8/단순0.6) × 완료율 × 역할 배율 × 인용 보너스<br/>
          · <strong>일정</strong>: 마감 준수율 (최대 10점) · <strong>소통</strong>: 피드백 채택×2 + 댓글×0.5<br/>
          · <strong>전문성</strong>: 업무 가중치 ÷ (1 + 재작업 횟수)
        </p>
      </div>

      {/* 교수 공유 링크 */}
      {isOwner && (
        <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, padding: "16px 20px", marginBottom: 20 }}>
          <div style={{ display:"flex", alignItems:"center", gap: 8, marginBottom: 6 }}>
            <span style={{ fontSize: 16 }}>🔗</span>
            <h3 style={{ color:T.text, fontSize:13, ...SS.w700 }}>교수 공유 링크</h3>
          </div>
          <p style={{ color: T.textMuted, fontSize: 11, marginBottom: 12 }}>로그인 없이 기여도 현황을 열람할 수 있는 링크를 생성합니다.</p>
          {shareUrl ? (
            <div>
              <div style={{ padding: "8px 12px", background: `${T.accent}08`, border: `1px solid ${T.accent}33`, borderRadius: 8, marginBottom: 8 }}>
                <span style={{ color: T.accent, fontSize: 11, fontFamily: "monospace", wordBreak: "break-all" }}>{shareUrl}</span>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={handleCopyShare} style={{ padding: "7px 16px", background: copiedShare ? T.success : T.accent, border: "none", borderRadius: 7, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                  {copiedShare ? "✓ 복사됨" : "📋 링크 복사"}
                </button>
                <button onClick={async () => { try { await onUpdateProject({ shareToken: "" }); notify("링크 비활성화됨."); } catch(e) { notify(e.message, "err"); } }}
                  style={{ padding: "7px 14px", background: "transparent", border: `1px solid ${T.danger}44`, borderRadius: 7, color: T.danger, fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>
                  🚫 비활성화
                </button>
              </div>
            </div>
          ) : (
            <button onClick={handleGenShare} disabled={genLoading}
              style={{ padding: "9px 20px", background: genLoading ? T.border2 : `linear-gradient(135deg,${T.accent},${T.accentSub})`, border: "none", borderRadius: 9, color: genLoading ? T.textMuted : "#fff", fontSize: 13, fontWeight: 700, cursor: genLoading ? "default" : "pointer", fontFamily: "inherit" }}>
              {genLoading ? "생성 중..." : "🔗 교수 공유 링크 생성"}
            </button>
          )}
        </div>
      )}

      {/* 종합 랭킹 바 차트 */}
      <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, padding: "18px 22px", marginBottom: 20 }}>
        <h3 style={{ color: T.text, fontSize: 13, fontWeight: 700, marginBottom: 14 }} id="contrib-ranking-title">🏆 종합 점수 랭킹</h3>
        {[...stats].sort((a,b) => b.totalScore - a.totalScore).map((s, rank) => (
          <div key={s.member.id} style={{ marginBottom: 10 }}>
            <div style={{ display:"flex", alignItems:"center", gap: 10, marginBottom: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 900, color: rank===0?"#f59e0b":rank===1?"#94a3b8":rank===2?"#b45309":T.textMuted, minWidth: 20 }}>
                {["🥇","🥈","🥉"][rank] ?? `#${rank+1}`}
              </span>
              <div style={{ width: 24, height: 24, borderRadius: "50%", background: s.avatarColor, display:"flex", alignItems:"center", justifyContent: "center", color: "#fff", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{s.member.name[0]}</div>
              <span style={{ color: T.text, fontSize: 12, fontWeight: 600, flex: 1 }}>{s.member.name}</span>
              <span style={{ color: T.accent, fontSize: 13, fontWeight: 900 }}>{s.totalScore}점</span>
            </div>
            <div style={{ background: T.border, borderRadius: 100, height: 8, overflow: "hidden", marginLeft: 54 }}>
              <div style={{ width: `${(s.totalScore / maxTotal) * 100}%`, height: "100%",
                background: rank===0?`linear-gradient(90deg,#f59e0b,#fbbf24)`:`linear-gradient(90deg,${T.accent},${T.accentSub})`,
                borderRadius: 100, transition: "width .9s" }} />
            </div>
          </div>
        ))}
      </div>

      {/* 팀원별 상세 카드 */}
      <div style={{ display:"flex", flexDirection:"column", gap: 14 }}>
        {stats.map(s => {
          const feedback = genAutoFeedback(s);
          const isExpanded = expandedId === s.member.id;
          return (
            <div key={s.member.id} style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, overflow: "hidden" }}>
              {/* 카드 헤더 */}
              <div onClick={() => setExpandedId(isExpanded ? null : s.member.id)}
                style={{ display:"flex", alignItems:"center", gap: 12, padding: "16px 20px", cursor: "pointer" }}
                onMouseEnter={e => e.currentTarget.style.background = T.surfaceHover}
                onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                <div style={{ width: 36, height: 36, borderRadius: "50%", background: s.avatarColor, flexShrink: 0, display:"flex", alignItems:"center", justifyContent: "center", color: "#fff", fontSize: 15, fontWeight: 700 }}>{s.member.name[0]}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ display:"flex", alignItems:"center", gap: 8, marginBottom: 2 }}>
                    <span style={{ color: T.text, fontSize: 14, fontWeight: 800 }}>{s.member.name}</span>
                    {s.overdue > 0 && <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 100, background: `${T.danger}15`, color: T.danger, fontWeight: 700 }}>⚠ 기한 초과 {s.overdue}건</span>}
                    {s.completionRate === 100 && s.total > 0 && <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 100, background: `${T.success}15`, color: T.success, fontWeight: 700 }}>✅ 전부 완료</span>}
                  </div>
                  {/* 점수 인라인 + 재작업 */}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    {[["활동", s.activityScore],["마감준수율", s.scheduleScore],["소통", s.communicationScore],["전문성", s.qualityScore],["품질", s.workQualityScore]].map(([label, val]) => (
                      <span key={label} style={{ fontSize: 10, color: T.textMuted }}>
                        {label} <strong style={{ color: T.text }}>{val}</strong>
                      </span>
                    ))}
                    {s.totalRework > 0 && (
                      <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 100, background: `${T.warn}15`, color: T.warn, fontWeight: 700 }}>
                        🔄 재작업 {s.totalRework}회
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ textAlign: "center", flexShrink: 0 }}>
                  <div style={{ fontSize: 22, fontWeight: 900, color: subScoreColor(s.totalScore, maxTotal) }}>{s.totalScore}</div>
                  <div style={{ fontSize: 9, color: T.textMuted }}>종합 점수</div>
                </div>
                <span style={{ ...SS.t12, color:T.textMuted }}>{isExpanded ? "▲" : "▼"}</span>
              </div>

              {isExpanded && (
                <div style={{ padding: "0 20px 18px", borderTop: `1px solid ${T.border}` }}>
                  {/* 5개 서브 점수 게이지 + 팀 평균 대비 */}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 14, marginBottom: 14 }}>
                    {[
                      { label: "⚡ 활동 점수",   val: s.activityScore,      avg: teamAvg.activityScore,      desc: `완료 ${s.done}/${s.total}개 · 역할 배율 ×${s.roleW?.toFixed(2)||"1.0"}` },
                      { label: "📅 마감 준수율", val: s.scheduleScore,      avg: teamAvg.scheduleScore,      desc: `마감 준수율 ${s.onTimeRate}% (최대 10점)` },
                      { label: "💬 소통 점수",   val: s.communicationScore, avg: teamAvg.communicationScore, desc: `채택 피드백 ${s.adoptedCount}건 · 댓글 ${s.commentCount}건 · 지원완료 ${s.helpDoneCount}건` },
                      { label: "🎯 전문성 점수", val: s.qualityScore,       avg: teamAvg.qualityScore,       desc: `재작업 ${s.totalRework}회 · 평균 가중치 ${s.avgWeight.toFixed(1)}` },
                      { label: "⭐ 품질 점수",   val: s.workQualityScore,   avg: teamAvg.workQualityScore,   desc: `1/(1+재작업) 합산 + 채택피드백 ${s.adoptedCount}건` },
                    ].map(({ label, val, avg: avgVal, desc }) => {
                      const maxVal = Math.max(val, avgVal||0, 1) * 1.2;
                      const myPct   = Math.min(100, (val / maxVal) * 100);
                      const avgPct  = Math.min(100, ((avgVal||0) / maxVal) * 100);
                      const diff    = Math.round((val - (avgVal||0)) * 10) / 10;
                      const diffColor = diff > 0 ? T.success : diff < 0 ? T.danger : T.textMuted;
                      return (
                        <div key={label} style={{ background: T.surfaceHover, borderRadius: 10, padding: "12px 14px", border: `1px solid ${T.border}` }}>
                          <div style={{ fontSize: 11, color: T.textMuted, marginBottom: 5 }}>{label}</div>
                          <div style={{ display:"flex", alignItems:"baseline", gap:6, marginBottom: 4 }}>
                            <div style={{ fontSize: 20, fontWeight: 900, color: T.accent }}>{val}</div>
                            {avgVal !== undefined && (
                              <span style={{ fontSize: 10, fontWeight: 700, color: diffColor }}>
                                {diff > 0 ? `▲ +${diff}` : diff < 0 ? `▼ ${diff}` : "= 평균"}
                              </span>
                            )}
                          </div>
                          {/* 게이지 — 팀 평균선 포함 */}
                          <div style={{ position:"relative", background: T.border, borderRadius: 100, height: 6, overflow: "visible", marginBottom: 6 }}>
                            {/* 내 점수 바 */}
                            <div style={{ width: `${myPct}%`, height: "100%", background: `linear-gradient(90deg,${T.accent},${T.accentSub})`, borderRadius: 100, transition: "width .9s" }} />
                            {/* 팀 평균 마커 */}
                            {avgVal !== undefined && (
                              <div style={{ position:"absolute", top:-2, left:`${avgPct}%`, width:2, height:10, background:T.warn, borderRadius:1, transform:"translateX(-50%)" }}
                                title={`팀 평균: ${avgVal}`} />
                            )}
                          </div>
                          <div style={{ display:"flex", justifyContent:"space-between", fontSize: 9, color: T.textMuted }}>
                            <span>{desc}</span>
                            {avgVal !== undefined && <span>팀평균 {avgVal}</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* 재작업된 작업명 목록 — 항상 표시 */}
                  <div style={{ marginBottom: 12 }}>
                    <p style={{ color: T.warn, fontSize: 11, fontWeight: 700, marginBottom: 6 }}>🔄 재작업 내역</p>
                    {s.reworkedTasks?.length > 0 ? (
                      <div style={{ display:"flex", flexDirection:"column", gap: 4 }}>
                        {s.reworkedTasks.map((r, i) => (
                          <div key={i} style={{ display:"flex", alignItems:"center", gap: 8, padding: "6px 10px", background: `${T.warn}08`, border: `1px solid ${T.warn}33`, borderRadius: 7 }}>
                            <span style={{ fontSize: 13, flexShrink: 0 }}>🔄</span>
                            <span style={{ fontSize: 11, flex: 1, color: T.text }}>{r.title}</span>
                            <span style={{ fontSize: 10, fontWeight: 700, color: T.warn, flexShrink: 0, padding:"1px 7px", borderRadius:100, background:`${T.warn}15` }}>
                              {r.count}회 재작업
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p style={{ fontSize: 11, color: T.success, padding: "5px 10px", background: `${T.success}08`, border:`1px solid ${T.success}22`, borderRadius: 7 }}>✅ 재작업 없음</p>
                    )}
                  </div>

                  {/* 마감 기한 준수 상세 (이시현 PDF 반영) */}
                  {s.deadlineGaps.length > 0 && (
                    <div style={{ marginBottom: 12 }}>
                      <p style={{ color: T.textSub, fontSize: 11, fontWeight: 700, marginBottom: 6 }}>📆 마감 기한 준수 내역</p>
                      <div style={{ display:"flex", flexDirection:"column", gap: 4 }}>
                        {s.deadlineGaps.slice(0, 5).map((g, i) => (
                          <div key={i} style={{ display:"flex", alignItems:"center", gap: 8, padding: "5px 10px", background: T.surfaceHover, borderRadius: 7 }}>
                            <span style={{ fontSize: 11, flex: 1, color: T.text, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{g.title}</span>
                            <span style={{ fontSize: 11, fontWeight: 700, color: g.gap >= 0 ? T.success : T.danger, flexShrink: 0 }}>
                              {g.gap >= 0 ? `D-${g.gap} 완료` : `${Math.abs(g.gap)}일 지연`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* AI 자동 피드백 */}
                  {feedback.length > 0 && (
                    <div>
                      <p style={{ color: T.textSub, fontSize: 11, fontWeight: 700, marginBottom: 6 }}>🤖 자동 피드백</p>
                      <div style={{ display:"flex", flexDirection:"column", gap: 5 }}>
                        {feedback.map((fb, i) => (
                          <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 8, padding: "7px 10px", background: `${T.accent}08`, borderRadius: 8, border: `1px solid ${T.accent}20` }}>
                            <span style={{ fontSize: 13, flexShrink: 0 }}>{fb.icon}</span>
                            <span style={{ color: T.textSub, fontSize: 11, lineHeight: 1.5 }}>{fb.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 비교 요약 테이블 */}
      {stats.length > 1 && (
        <div style={{ ...SS.card(T), padding:"18px 22px", marginTop:14 }}>
          <h3 style={{ color:T.text, fontSize:13, fontWeight:700, marginBottom:14 }}>📋 팀원 비교표</h3>
          <div style={{ overflowX:"auto" }}>
            <table style={{ width:"100%", borderCollapse:"collapse" }}>
              <ContribTableHeader T={T} cols={["팀원","담당","완료율","활동","일정","소통","전문성","종합","기한초과","재작업"]} />
              <tbody>
                {[...stats].sort((a,b)=>b.totalScore-a.totalScore).map((s,i)=>(
                  <ContribMemberRow key={s.member.id} T={T} s={s} i={i} cols={["담당","완료율","기한초과","재작업"]} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── PROFESSOR SHARE VIEW — 교수 계정 유도 ─────────────────────
function ProfessorShareView({ T, token }) {
  // 공유 링크 접근 시: 단일 프로젝트 미리보기 + 교수 계정 가입 유도
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  useEffect(() => {
    sbGetProjectByShareToken(token)
      .then(p => setProject(p))
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) return (
    <div style={{ minHeight:"100vh", background:T.bg, display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"'Pretendard','Apple SD Gothic Neo',sans-serif" }}>
      <div style={{ textAlign:"center" }}>
        <div style={{ width:40, height:40, border:`3px solid ${T.accent}`, borderTopColor:"transparent", borderRadius:"50%", margin:"0 auto 16px", animation:"spin 1s linear infinite" }} />
        <p style={{ color:T.textSub, fontSize:14 }}>프로젝트 정보를 불러오는 중...</p>
      </div>
    </div>
  );
  if (error) return (
    <div style={{ minHeight:"100vh", background:T.bg, display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"'Pretendard','Apple SD Gothic Neo',sans-serif" }}>
      <div style={{ textAlign:"center", padding:32, maxWidth:400 }}>
        <p style={{ fontSize:40, marginBottom:12 }}>🔒</p>
        <p style={{ color:T.text, fontSize:16, fontWeight:700, marginBottom:8 }}>유효하지 않은 링크입니다</p>
        <p style={{ color:T.textMuted, fontSize:13 }}>{error}</p>
      </div>
    </div>
  );
  if (!project) return null;

  const stats = calcContribStats(project);
  const maxScore = Math.max(...stats.map(s => s.totalScore), 1);
  const teamAvg  = useMemo(() => {
    if (!stats.length) return {};
    const keys = ["activityScore","scheduleScore","communicationScore","qualityScore","workQualityScore","totalScore"];
    const avg = {};
    keys.forEach(k => { avg[k] = Math.round(stats.reduce((s,m) => s+(m[k]||0), 0) / stats.length * 10) / 10; });
    return avg;
  }, [stats]);
  const total = project.procedures.reduce((a,s)=>a+s.tasks.length,0);
  const done  = project.procedures.reduce((a,s)=>a+s.tasks.filter(t=>t.status==="done").length,0);
  const pct   = total ? Math.round(done/total*100) : 0;
  const today = new Date().toISOString().slice(0,10);
  const overdueTotal = project.procedures.flatMap(p=>p.tasks).filter(t=>t.status!=="done"&&t.deadline&&t.deadline<today).length;

  return (
    <div style={{ minHeight:"100vh", background:T.bg, fontFamily:"'Pretendard','Apple SD Gothic Neo',sans-serif" }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

      {/* 상단 배너: 교수 계정 유도 */}
      <div style={{ background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, padding:"14px 32px", display:"flex", alignItems:"center", gap:16, flexWrap:"wrap" }}>
        <div style={{ flex:1 }}>
          <p style={{ color:"#fff", fontSize:13, fontWeight:700, marginBottom:2 }}>👨‍🏫 교수 전용 계정을 만들면 담당 프로젝트를 한 곳에서 모두 관리할 수 있습니다</p>
          <p style={{ color:"rgba(255,255,255,0.8)", fontSize:11 }}>지금은 단일 프로젝트 미리보기입니다. 교수 계정으로 로그인하면 초대코드 한 번으로 모든 팀의 기여도를 통합 열람할 수 있습니다.</p>
        </div>
        <a href={window.location.pathname} style={{ padding:"8px 18px", background:"#fff", borderRadius:9, color:T.accent, fontSize:13, fontWeight:800, textDecoration:"none", flexShrink:0, whiteSpace:"nowrap" }}>
          👨‍🏫 교수 계정 만들기 →
        </a>
      </div>

      {/* 헤더 */}
      <div style={{ background:T.surface, borderBottom:`1px solid ${T.border}`, padding:"18px 32px", display:"flex", alignItems:"center", gap:14 }}>
        <div style={{ width:44, height:44, borderRadius:12, background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:20 }}>📄</div>
        <div style={{ flex:1 }}>
          <h1 style={{ color:T.text, fontSize:20, fontWeight:800, marginBottom:2 }}>{project.name}</h1>
          <p style={{ color:T.textMuted, fontSize:12 }}>{project.topic||"대주제 미설정"} · {project.startDate||"?"} ~ {project.endDate||"?"} · 팀원 {project.members.length}명</p>
        </div>
      </div>

      <div style={{ maxWidth:1000, margin:"0 auto", padding:"28px 24px" }}>

        {/* 요약 카드 */}
        <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:12, marginBottom:24 }}>
          {[
            ["전체 작업", total, T.accent, "📋"],
            ["완료", done, T.success, "✅"],
            [`완료율`, `${pct}%`, pctColor(pct,T), "📈"],
            ["기한 초과", overdueTotal, overdueTotal>0?T.danger:T.success, overdueTotal>0?"⚠️":"✨"],
          ].map(([l,v,c,ic])=>(
            <div key={l} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:14, padding:"18px 16px", textAlign:"center" }}>
              <div style={{ fontSize:24, marginBottom:8 }}>{ic}</div>
              <div style={{ fontSize:24, fontWeight:900, color:c, marginBottom:3 }}>{v}</div>
              <div style={{ ...SS.t12, color:T.textMuted }}>{l}</div>
            </div>
          ))}
        </div>

        {/* 점수 공식 안내 */}
        <div style={{ background:`${T.accent}08`, border:`1px solid ${T.accent}22`, borderRadius:12, padding:"12px 18px", marginBottom:20 }}>
          <p style={{ color:T.accent, fontSize:11, fontWeight:700, marginBottom:4 }}>📐 기여도 점수 산출 공식</p>
          <p style={{ color:T.textSub, fontSize:11, lineHeight:1.8 }}>
            <strong>종합 점수</strong> = 활동 점수 + 일정 점수 + 소통 점수 + 전문성 점수<br/>
            · <strong>활동</strong>: 업무 중요도(핵심1.4/주요1.2/보조0.8/단순0.6) × 완료율 × 역할 배율 × 인용 보너스<br/>
            · <strong>일정</strong>: 마감 준수율 (최대 10점) &nbsp;·&nbsp; <strong>소통</strong>: 피드백 채택×2 + 댓글×0.5<br/>
            · <strong>전문성</strong>: 업무 가중치 ÷ (1 + 재작업 횟수)
          </p>
        </div>

        {/* 종합 랭킹 */}
        <div style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:14, padding:"20px 24px", marginBottom:20 }}>
          <h2 style={{ color:T.text, fontSize:15, fontWeight:800, marginBottom:16 }}>🏆 종합 기여도 랭킹</h2>
          {[...stats].sort((a,b)=>b.totalScore-a.totalScore).map((s,rank)=>(
            <div key={s.member.id} style={{ marginBottom:14 }}>
              <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:5 }}>
                <span style={{ fontSize:16, fontWeight:900, color:rank===0?"#f59e0b":rank===1?"#94a3b8":rank===2?"#b45309":T.textMuted, minWidth:24 }}>
                  {["🥇","🥈","🥉"][rank] ?? `#${rank+1}`}
                </span>
                <div style={{ width:32,height:32,borderRadius:"50%",background:s.avatarColor,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontSize:14,fontWeight:700 }}>{s.member.name[0]}</div>
                <div style={{ flex:1 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                    <span style={{ color:T.text, fontSize:14, fontWeight:800 }}>{s.member.name}</span>
                    {s.overdue>0 && <span style={{ fontSize:10, padding:"1px 7px", borderRadius:100, background:`${T.danger}15`, color:T.danger, fontWeight:700 }}>⚠ {s.overdue}건 기한초과</span>}
                    {s.completionRate===100&&s.total>0 && <span style={{ fontSize:10, padding:"1px 7px", borderRadius:100, background:`${T.success}15`, color:T.success, fontWeight:700 }}>✅ 전부 완료</span>}
                  </div>
                  <div style={{ display:"flex", gap:10, marginTop:2 }}>
                    {[["활동",s.activityScore],["마감준수율",s.scheduleScore],["소통",s.communicationScore],["전문성",s.qualityScore],["품질",s.workQualityScore]].map(([l,v])=>(
                      <span key={l} style={{ ...SS.t10, color:T.textMuted }}>{l} <strong style={{ color:T.text }}>{v}</strong></span>
                    ))}
                  </div>
                </div>
                <div style={{ textAlign:"right", flexShrink:0 }}>
                  <div style={{ fontSize:22, fontWeight:900, color:rank===0?"#f59e0b":T.accent }}>{s.totalScore}</div>
                  <div style={{ ...SS.t10, color:T.textMuted }}>종합점수</div>
                </div>
              </div>
              <div style={{ background:T.border, borderRadius:100, height:9, overflow:"hidden", marginLeft:66 }}>
                <div style={{ width:`${(s.totalScore/maxScore)*100}%`, height:"100%",
                  background:rank===0?`linear-gradient(90deg,#f59e0b,#fbbf24)`:`linear-gradient(90deg,${T.accent},${T.accentSub})`,
                  borderRadius:100, transition:"width 1s" }} />
              </div>
            </div>
          ))}
        </div>

        {/* 팀원별 상세 평가 카드 (기여도 탭과 동일 수준) */}
        <h2 style={{ color:T.text, fontSize:15, fontWeight:800, marginBottom:12 }}>👤 팀원별 상세 평가</h2>
        <div style={{ display:"flex", flexDirection:"column", gap:14, marginBottom:24 }}>
          {stats.map(s => {
            const feedback = genAutoFeedback(s);
            const isExpanded = expandedId === s.member.id;
            const mr = s.member.memberRoles || {};
            const roleLabel = mr.lead?.name || (mr.support1?.name ? "서포트" : "미지정");
            return (
              <div key={s.member.id} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:14, overflow:"hidden" }}>
                {/* 카드 헤더 — 클릭으로 펼치기 */}
                <div onClick={() => setExpandedId(isExpanded ? null : s.member.id)}
                  style={{ display:"flex", alignItems:"center", gap:12, padding:"16px 20px", cursor:"pointer" }}
                  onMouseEnter={e => e.currentTarget.style.background = T.surfaceHover}
                  onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                  <div style={{ width:40,height:40,borderRadius:"50%",background:s.avatarColor,flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontSize:17,fontWeight:700 }}>{s.member.name[0]}</div>
                  <div style={{ flex:1 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:3 }}>
                      <span style={{ color:T.text, fontSize:15, fontWeight:800 }}>{s.member.name}</span>
                      <span style={{ fontSize:10, padding:"1px 7px", borderRadius:100, background:`${T.accent}12`, color:T.accent, fontWeight:600 }}>{roleLabel}</span>
                      {s.overdue>0 && <span style={{ fontSize:10, padding:"1px 6px", borderRadius:100, background:`${T.danger}15`, color:T.danger, fontWeight:700 }}>⚠ {s.overdue}건 기한초과</span>}
                      {s.completionRate===100&&s.total>0 && <span style={{ fontSize:10, padding:"1px 6px", borderRadius:100, background:`${T.success}15`, color:T.success, fontWeight:700 }}>✅ 전부 완료</span>}
                    </div>
                    <div style={{ display:"flex", gap:12 }}>
                      {[["활동",s.activityScore],["마감준수율",s.scheduleScore],["소통",s.communicationScore],["전문성",s.qualityScore],["품질",s.workQualityScore]].map(([l,v])=>(
                        <span key={l} style={{ ...SS.t11, color:T.textMuted }}>{l} <strong style={{ color:T.text }}>{v}</strong></span>
                      ))}
                    </div>
                  </div>
                  <div style={{ textAlign:"center", flexShrink:0 }}>
                    <div style={{ fontSize:26, fontWeight:900, color:s.totalScore/maxScore>=0.8?T.success:s.totalScore/maxScore>=0.5?T.warn:T.danger }}>{s.totalScore}</div>
                    <div style={{ fontSize:9, color:T.textMuted }}>종합 점수</div>
                  </div>
                  <span style={{ color:T.textMuted, fontSize:14, marginLeft:4 }}>{isExpanded?"▲":"▼"}</span>
                </div>

                {isExpanded && (
                  <div style={{ padding:"0 20px 20px", borderTop:`1px solid ${T.border}` }}>
                    {/* 5개 점수 게이지 + 팀 평균 대비 */}
                    <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginTop:16, marginBottom:14 }}>
                      {[
                        { label:"⚡ 활동 점수",   val:s.activityScore,      avg:teamAvg.activityScore,      desc:`완료 ${s.done}/${s.total}개 · 역할 배율 ×${s.roleW?.toFixed(2)||"1.0"}` },
                        { label:"📅 마감 준수율", val:s.scheduleScore,      avg:teamAvg.scheduleScore,      desc:`마감 준수율 ${s.onTimeRate}% (최대 10점)` },
                        { label:"💬 소통 점수",   val:s.communicationScore, avg:teamAvg.communicationScore, desc:`채택 피드백 ${s.adoptedCount}건 · 댓글 ${s.commentCount}건` },
                        { label:"🎯 전문성 점수", val:s.qualityScore,       avg:teamAvg.qualityScore,       desc:`재작업 ${s.totalRework}회 · 가중치 ${s.avgWeight.toFixed(1)}` },
                        { label:"⭐ 품질 점수",   val:s.workQualityScore,   avg:teamAvg.workQualityScore,   desc:`1/(1+재작업) 합산 + 채택피드백 ${s.adoptedCount}건` },
                      ].map(({ label, val, avg: avgVal, desc }) => {
                        const maxVal = Math.max(val, avgVal||0, 1) * 1.2;
                        const myPct  = Math.min(100, (val / maxVal) * 100);
                        const avgPct = Math.min(100, ((avgVal||0) / maxVal) * 100);
                        const diff   = Math.round((val - (avgVal||0)) * 10) / 10;
                        const diffColor = diff > 0 ? T.success : diff < 0 ? T.danger : T.textMuted;
                        return (
                          <div key={label} style={{ background:T.surfaceHover, borderRadius:10, padding:"12px 14px", border:`1px solid ${T.border}` }}>
                            <div style={{ fontSize:11, color:T.textMuted, marginBottom:5 }}>{label}</div>
                            <div style={{ display:"flex", alignItems:"baseline", gap:6, marginBottom:4 }}>
                              <div style={{ fontSize:22, fontWeight:900, color:T.accent }}>{val}</div>
                              {avgVal !== undefined && (
                                <span style={{ fontSize:10, fontWeight:700, color:diffColor }}>
                                  {diff > 0 ? `▲ +${diff}` : diff < 0 ? `▼ ${diff}` : "= 평균"}
                                </span>
                              )}
                            </div>
                            <div style={{ position:"relative", background:T.border, borderRadius:100, height:5, overflow:"visible", marginBottom:5 }}>
                              <div style={{ width:`${myPct}%`, height:"100%", background:`linear-gradient(90deg,${T.accent},${T.accentSub})`, borderRadius:100 }} />
                              {avgVal !== undefined && (
                                <div style={{ position:"absolute", top:-2, left:`${avgPct}%`, width:2, height:9, background:T.warn, borderRadius:1, transform:"translateX(-50%)" }}
                                  title={`팀 평균: ${avgVal}`} />
                              )}
                            </div>
                            <div style={{ display:"flex", justifyContent:"space-between", ...SS.t10, color:T.textMuted }}>
                              <span>{desc}</span>
                              {avgVal !== undefined && <span>팀평균 {avgVal}</span>}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* 재작업된 작업명 목록 */}
                    {s.reworkedTasks?.length > 0 && (
                      <div style={{ marginBottom:12 }}>
                        <p style={{ color:T.warn, fontSize:11, fontWeight:700, marginBottom:6 }}>🔄 재작업 발생 작업</p>
                        <div style={{ display:"flex", flexDirection:"column", gap:4 }}>
                          {s.reworkedTasks.map((r,i)=>(
                            <div key={i} style={{ display:"flex", alignItems:"center", gap:8, padding:"6px 10px", background:`${T.warn}08`, border:`1px solid ${T.warn}33`, borderRadius:7 }}>
                              <span style={{ fontSize:13, flexShrink:0 }}>🔄</span>
                              <span style={{ fontSize:11, flex:1, color:T.text }}>{r.title}</span>
                              <span style={{ fontSize:10, fontWeight:700, color:T.warn, flexShrink:0, padding:"1px 7px", borderRadius:100, background:`${T.warn}15` }}>
                                {r.count}회 재작업
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 마감 준수 내역 */}
                    {s.deadlineGaps.length > 0 && (
                      <div style={{ marginBottom:12 }}>
                        <p style={{ color:T.textSub, fontSize:11, fontWeight:700, marginBottom:6 }}>📆 마감 기한 준수 내역</p>
                        <div style={{ display:"flex", flexDirection:"column", gap:4 }}>
                          {s.deadlineGaps.slice(0,5).map((g,i)=>(
                            <div key={i} style={{ display:"flex", alignItems:"center", gap:8, padding:"5px 10px", background:T.surfaceHover, borderRadius:7 }}>
                              <span style={{ fontSize:11, flex:1, color:T.text, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{g.title}</span>
                              <span style={{ fontSize:11, fontWeight:700, color:g.gap>=0?T.success:T.danger, flexShrink:0 }}>
                                {g.gap>=0?`D-${g.gap} 완료`:`${Math.abs(g.gap)}일 지연`}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 교수용 활동 분석 */}
                    {(() => {
                      const analysis = genProfessorAnalysis(s, stats);
                      if (!analysis.length) return null;
                      return (
                        <div>
                          <p style={{ color:T.textSub, fontSize:11, fontWeight:700, marginBottom:6 }}>📋 활동 분석</p>
                          <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
                            {analysis.map((a,i)=>(
                              <div key={i} style={{ display:"flex", alignItems:"flex-start", gap:8, padding:"7px 10px",
                                background: a.level==="good"?`${T.success}08`:a.level==="warn"?`${T.danger}08`:`${T.accent}08`,
                                borderRadius:8, border:`1px solid ${a.level==="good"?T.success:a.level==="warn"?T.danger:T.accent}22` }}>
                                <span style={{ fontSize:12, flexShrink:0 }}>{a.level==="good"?"✅":a.level==="warn"?"⚠️":"ℹ️"}</span>
                                <span style={{ color:T.textSub, fontSize:11, lineHeight:1.5 }}>{a.text}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 비교표 */}
        <div style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:14, padding:"20px 24px", marginBottom:28 }}>
          <h2 style={{ color:T.text, fontSize:15, fontWeight:800, marginBottom:14 }}>📋 팀원 기여도 비교표</h2>
          <div style={{ overflowX:"auto" }}>
            <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12 }}>
              <thead>
                <tr style={{ borderBottom:`2px solid ${T.border}` }}>
                  {["이름","역할","담당","완료율","활동","일정","소통","전문성","종합점수","기한초과","재작업","댓글"].map(h=>(
                    <th key={h} style={{ padding:"8px 10px", color:T.textMuted, fontWeight:700, textAlign:"left", whiteSpace:"nowrap" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...stats].sort((a,b)=>b.totalScore-a.totalScore).map((s,i)=>{
                  const mr2 = s.member.memberRoles||{};
                  const rl = mr2.lead?.name||(mr2.support1?.name?"서포트":"—");
                  return (
                    <tr key={s.member.id} style={{ borderBottom:`1px solid ${T.border}`, background:i%2===0?"transparent":`${T.border}22` }}>
                      <td style={{ padding:"9px 10px" }}>
                        <div style={{ display:"flex", alignItems:"center", gap:7 }}>
                          <div style={{ width:22,height:22,borderRadius:"50%",background:s.avatarColor,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontSize:9,fontWeight:700 }}>{s.member.name[0]}</div>
                          <span style={{ color:T.text, fontWeight:600 }}>{s.member.name}</span>
                        </div>
                      </td>
                      <td style={{ padding:"9px 10px" }}><span style={{ fontSize:10, padding:"1px 6px", borderRadius:100, background:`${T.accent}12`, color:T.accent }}>{rl}</span></td>
                      <td style={{ padding:"9px 10px", color:T.textSub }}>{s.total}</td>
                      <td style={{ padding:"9px 10px" }}>
                        <span style={{ padding:"2px 7px", borderRadius:100, fontSize:11, fontWeight:700,
                          background:pctBg(s.completionRate,T),
                          color:pctColor(s.completionRate,T) }}>{s.completionRate}%</span>
                      </td>
                      <td style={{ padding:"9px 10px", color:T.accent, ...SS.w700 }}>{s.activityScore}</td>
                      <td style={{ padding:"9px 10px", color:T.accent, ...SS.w700 }}>{s.scheduleScore}</td>
                      <td style={{ padding:"9px 10px", color:T.accent, ...SS.w700 }}>{s.communicationScore}</td>
                      <td style={{ padding:"9px 10px", color:T.accent, ...SS.w700 }}>{s.qualityScore}</td>
                      <td style={{ padding:"9px 10px" }}>
                        <span style={{ padding:"2px 9px", borderRadius:100, fontSize:13, fontWeight:900, background:`${T.accent}15`, color:T.accent }}>{s.totalScore}</span>
                      </td>
                      <td style={{ padding:"9px 10px", color:s.overdue>0?T.danger:T.textMuted, fontWeight:s.overdue>0?700:400 }}>{s.overdue}</td>
                      <td style={{ padding:"9px 10px", color:s.totalRework>0?T.warn:T.textMuted }}>{s.totalRework}</td>
                      <td style={{ padding:"9px 10px", color:T.textSub }}>{s.commentCount}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p style={{ color:T.textMuted, fontSize:10, marginTop:12 }}>
            * 활동=완료작업×중요도×역할가중치 · 마감준수율=기한내완료÷전체(10점) · 소통=피드백채택×2+댓글×0.5+지원완료×1.5 · 전문성=절차가중치×작업가중치÷(1+재작업) · 품질=Σ[1/(1+재작업)]+채택피드백수
          </p>
        </div>

        {/* 하단 교수 계정 유도 배너 */}
        <div style={{ background:`linear-gradient(135deg,${T.accent}15,${T.accentSub}10)`, border:`1px solid ${T.accent}33`, borderRadius:16, padding:"24px 28px", textAlign:"center" }}>
          <div style={{ fontSize:32, marginBottom:10 }}>👨‍🏫</div>
          <h3 style={{ color:T.text, fontSize:16, fontWeight:800, marginBottom:6 }}>더 많은 기능이 필요하신가요?</h3>
          <p style={{ color:T.textSub, fontSize:13, marginBottom:16, lineHeight:1.7 }}>
            <strong>교수 계정</strong>으로 가입하면 담당 모든 팀의 프로젝트를 <strong>하나의 대시보드</strong>에서 통합 관리할 수 있습니다.<br/>
            팀별 초대코드를 한 번씩 입력하면 이후엔 로그인만으로 전체 현황을 한눈에 볼 수 있습니다.
          </p>
          <a href={window.location.pathname}
            style={{ display:"inline-block", padding:"11px 32px", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, borderRadius:10, color:"#fff", fontSize:14, fontWeight:800, textDecoration:"none" }}>
            교수 계정으로 시작하기 →
          </a>
        </div>
      </div>
    </div>
  );
}

// ─── DASHBOARD ───────────────────────────────────────────
function DashTab({ T, project, pct, onAddProcedure, onUpdateProcedure, onDeleteProcedure, onReorderProcedures, onTaskChange, notify, onUpdateFlowGraph }) {
  const total = project.procedures.reduce((a, s) => a + s.tasks.length, 0);
  const done  = project.procedures.reduce((a, s) => a + s.tasks.filter(t => t.status === "done").length, 0);
  const doing = project.procedures.reduce((a, s) => a + s.tasks.filter(t => t.status === "doing").length, 0);
  const todayStr = new Date().toISOString().slice(0, 10);

  // 프로젝트 기간 계산
  const startDate = project.startDate || null;
  const endDate   = project.endDate   || null;
  const today     = new Date(); today.setHours(0,0,0,0);
  const start     = startDate ? new Date(startDate) : null;
  const end       = endDate   ? new Date(endDate)   : null;
  const totalDays = (start && end) ? Math.max(1, Math.ceil((end - start) / 86400000)) : null;
  const elapsedDays = start ? Math.max(0, Math.ceil((today - start) / 86400000)) : null;
  const remainDays  = end   ? Math.ceil((end - today) / 86400000) : null;
  // 기간 기준 진행률
  const datePct = (totalDays && elapsedDays !== null) ? Math.min(100, Math.round(elapsedDays / totalDays * 100)) : null;
  // 완료 퍼센테이지
  const taskPct = total ? Math.round(done / total * 100) : 0;
  // 기간 대비 작업 진행 차이 (날짜 기준보다 빠른지 느린지)
  const pctDiff = (datePct !== null) ? taskPct - datePct : null;

  return (
    <div style={{ display:"flex", flexDirection:"column", height:"calc(100vh - 80px)", gap:0 }}>
      {/* 헤더 */}
      <div style={{ marginBottom: 12, flexShrink:0 }}>
        <h1 style={{ color: T.text, fontSize: 22, fontWeight: 800, marginBottom: 2 }}>{project.name}</h1>
        <p style={{ color: T.textSub, fontSize: 12 }}>💡 {project.topic || "대주제 미설정"}</p>
      </div>

      {/* 전체 진행 현황 + 팀원 현황 — 50/50 나란히 */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10, flexShrink:0 }}>
        {/* 전체 진행 현황 */}
        <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 13, padding: "16px 18px" }}>
          <h3 style={{ color: T.text, fontSize: 12, fontWeight: 700, marginBottom: 12 }}>📈 전체 진행 현황</h3>
          <div style={{ marginBottom: datePct !== null ? 10 : 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
              <span style={{ color:T.textSub, fontSize:11 }}>✅ 작업 완료율</span>
              <span style={{ color: T.accent, fontSize: 12, fontWeight: 800 }}>{taskPct}%</span>
            </div>
            <div style={{ background: T.border, borderRadius: 100, height: 6, overflow: "hidden", marginBottom: 5 }}>
              <div style={{ width: `${taskPct}%`, height: "100%", background: `linear-gradient(90deg,${T.accent},${T.accentSub})`, borderRadius: 100, transition: "width .8s" }} />
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              {[["미진행", total-done-doing, "#94a3b8"],["진행중", doing, T.warn],["완료", done, T.success]].map(([l,v,c]) => (
                <div key={l} style={{ display:"flex", alignItems:"center", gap:3 }}>
                  <div style={{ width:5, height:5, borderRadius:"50%", background:c }} />
                  <span style={{ color:T.textSub, fontSize:9 }}>{l} {v}</span>
                </div>
              ))}
            </div>
          </div>
          {datePct !== null && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
                <span style={{ color:T.textSub, fontSize:11 }}>📅 기간 진행률</span>
                <span style={{ color: T.warn, fontSize: 12, fontWeight: 800 }}>{datePct}%</span>
              </div>
              <div style={{ background: T.border, borderRadius: 100, height: 6, overflow: "hidden", marginBottom: 5 }}>
                <div style={{ width: `${datePct}%`, height: "100%", background: `linear-gradient(90deg,${T.warn},#f97316)`, borderRadius: 100, transition: "width .8s" }} />
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <span style={{ color: T.textSub, fontSize: 9 }}>경과 {elapsedDays}일 / 총 {totalDays}일</span>
                {remainDays !== null && <span style={{ color: remainDays < 0 ? T.danger : remainDays <= 3 ? T.warn : T.success, fontSize: 9, fontWeight: 700 }}>{remainDays < 0 ? `⚠ ${Math.abs(remainDays)}일 초과` : remainDays === 0 ? "🔴 오늘 마감" : `D-${remainDays}`}</span>}
              </div>
            </div>
          )}
          {pctDiff !== null && (
            <div style={{ marginTop: 8, padding: "5px 9px", borderRadius: 7, background: pctDiff >= 0 ? `${T.success}12` : `${T.danger}10`, border: `1px solid ${pctDiff >= 0 ? T.success : T.danger}33` }}>
              <span style={{ color: pctDiff >= 0 ? T.success : T.danger, fontSize: 10, fontWeight: 700 }}>{pctDiff >= 0 ? `🚀 일정보다 ${pctDiff}% 앞서` : `⚠️ 일정보다 ${Math.abs(pctDiff)}% 뒤처짐`}</span>
            </div>
          )}
          {datePct === null && <p style={{ color: T.textMuted, fontSize: 10, marginTop: 6 }}>💡 설정 탭에서 시작일/종료일 입력 시 기간 진행률 표시</p>}
        </div>
        {/* 팀원 현황 */}
        <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 13, padding: "16px 18px" }}>
          <h3 style={{ color: T.text, fontSize: 12, fontWeight: 700, marginBottom: 12 }}>👥 팀원 현황</h3>
          <div style={{ display:"flex", flexDirection:"column", gap: 8 }}>
            {project.members.map(m => {
              const mt = project.procedures.flatMap(p => p.tasks.filter(t => t.memberId === m.id));
              const md = mt.filter(t => t.status === "done").length;
              const mp = mt.length ? Math.round(md / mt.length * 100) : 0;
              return (
                <div key={m.id} style={{ display:"flex", alignItems:"center", gap: 8 }}>
                  <div style={{ width: 22, height: 22, borderRadius: "50%", background: T.accent, display:"flex", alignItems:"center", justifyContent: "center", color: "#fff", fontSize: 10, fontWeight: 700, flexShrink: 0 }}>{m.name[0]}</div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                      <span style={{ color: T.text, fontSize: 11, fontWeight: 600, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{m.name}</span>
                      <span style={{ color: T.textMuted, fontSize: 9, flexShrink: 0 }}>{md}/{mt.length}</span>
                    </div>
                    <div style={{ background: T.border, borderRadius: 100, height: 4 }}>
                      <div style={{ width: `${mp}%`, height: "100%", background: T.accent, borderRadius: 100, transition: "width .6s" }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── DAG 흐름 위젯 — 나머지 공간 채우기 ── */}
      <div style={{ flex:1, minHeight:0, overflow:"hidden" }}>
        <DashFlowWidget T={T} project={project}
          onUpdateProcedure={onUpdateProcedure}
          onDeleteProcedure={onDeleteProcedure}
          onTaskChange={onTaskChange}
          onUpdateFlowGraph={onUpdateFlowGraph}
          notify={notify}
          readOnly={true}
          fillHeight={true} />
      </div>
    </div>
  );
}

// ─── DASH FLOW WIDGET: DAG 뷰어 + 노션 스타일 슬라이드 패널 ───────────
function DashFlowWidget({ T, project, onUpdateProcedure, onDeleteProcedure, onTaskChange, onUpdateFlowGraph, notify, readOnly = false, onAddTask, onDeleteTask, onFileUpload, onOpenTaskDetail, loginName, onAddProcedure, fillHeight = false }) {
  const [selectedProcId, setSelectedProcId] = useState(null);
  const [panelW, setPanelW]               = useState(320);
  const [isResizing, setIsResizing]       = useState(false);
  const [pan,  setPan]   = useState({ x: 20, y: 20 });
  const [zoom, setZoom]  = useState(0.85);
  const [localNodes, setLocalNodes]       = useState(null);
  const [localEdges, setLocalEdges]       = useState(null);
  // 패널 작업 추가 state (false or procId string)
  const [panelAdding, setPanelAdding]     = useState(false);
  const [panelNewTitle, setPanelNewTitle] = useState("");
  const [panelNewMember, setPanelNewMember] = useState("");
  const svgRef           = useRef(null);
  const containerRef     = useRef(null);
  const isPanning        = useRef(null);
  const isDraggingNode   = useRef(null);
  const resizeStartX     = useRef(null);
  const resizeStartW     = useRef(null);
  const [editingNodeId, setEditingNodeId] = useState(null);
  const [editName, setEditName]           = useState("");
  const [confirmDelId, setConfirmDelId]   = useState(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState(null); // 선택된 엣지
  const [connectFrom, setConnectFrom]     = useState(null); // 클릭-클릭 연결 시작 노드

  const graph  = project.flowGraph || { nodes: [], edges: [] };
  const procs  = project.procedures || [];
  const NODE_W = 120, NODE_H = 50;

  // flowGraph 업데이트 — 로컬 즉시 반영 + DB 저장
  const updateGraph = (newGraph) => {
    setLocalNodes(newGraph.nodes);
    setLocalEdges(newGraph.edges);
    if (onUpdateFlowGraph) onUpdateFlowGraph(newGraph);
  };

  const selectedProc = selectedProcId ? procs.find(p => p.id === selectedProcId) : null;
  const selectedProcTasks = selectedProc
    ? (project.procedures.find(p => p.id === selectedProcId)?.tasks || [])
    : [];

  // flowGraph가 비어 있으면 절차 목록 기반 선형 레이아웃으로 자동 생성
  // 저장된 flowGraph가 있으면 그것을 그대로 사용 (병렬 구조 보존)
  const effectiveGraph = (() => {
    const baseNodes = localNodes || graph.nodes;
    const baseEdges = localEdges !== null ? localEdges : graph.edges;
    if (baseNodes.length > 0) return { nodes: baseNodes, edges: baseEdges };
    // 자동 생성 (뷰 전용, 저장 안 함) - 직렬 레이아웃
    return {
      nodes: procs.map((p, i) => ({ id: "auto_" + p.id, procId: p.id, x: 40 + i * (NODE_W + 50), y: 80 })),
      edges: procs.slice(0, -1).map((p, i) => ({ id: "ae_" + i, from: "auto_" + p.id, to: "auto_" + procs[i+1].id })),
    };
  })();

  // 포트 위치
  const getPortPos = (node, portType) => {
    if (portType === "in")      return { x: node.x,          y: node.y + NODE_H/2 };
    if (portType === "out")     return { x: node.x + NODE_W, y: node.y + NODE_H/2 };
    if (portType === "out-top") return { x: node.x + NODE_W, y: node.y + NODE_H * 0.28 };
    if (portType === "out-bot") return { x: node.x + NODE_W, y: node.y + NODE_H * 0.72 };
    return { x: node.x + NODE_W/2, y: node.y + NODE_H/2 };
  };

  const edgePath = (x1,y1,x2,y2) => {
    const dx = Math.abs(x2-x1)*0.5 + 24;
    return `M${x1},${y1} C${x1+dx},${y1} ${x2-dx},${y2} ${x2},${y2}`;
  };

  const toSVG = (cx, cy) => {
    if (!svgRef.current) return { x:cx, y:cy };
    const r = svgRef.current.getBoundingClientRect();
    return { x: (cx - r.left - pan.x)/zoom, y: (cy - r.top - pan.y)/zoom };
  };

  // ── pointer 이벤트
  const onSVGDown = e => {
    if (e.target === svgRef.current || e.target.dataset?.canvas === "1") {
      isPanning.current = { sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y };
      setSelectedProcId(null);
      setSelectedEdgeId(null);
      setConnectFrom(null);
    }
  };
  const onSVGMove = e => {
    if (isPanning.current) {
      setPan({ x: isPanning.current.ox + e.clientX - isPanning.current.sx, y: isPanning.current.oy + e.clientY - isPanning.current.sy });
      return;
    }
    if (isDraggingNode.current) {
      const { nodeId, sx, sy, ox, oy } = isDraggingNode.current;
      const s0 = toSVG(sx, sy), s1 = toSVG(e.clientX, e.clientY);
      const dx = s1.x - s0.x, dy = s1.y - s0.y;
      isDraggingNode.current.curX = ox + dx;
      isDraggingNode.current.curY = oy + dy;
      isDraggingNode.current.moved = true;
      setPan(p => ({ ...p }));
      return;
    }
  };
  const onSVGUp = e => {
    if (isPanning.current) { isPanning.current = null; return; }
    if (isDraggingNode.current && isDraggingNode.current.moved) {
      const { nodeId, curX, curY } = isDraggingNode.current;
      setLocalNodes(prev => {
        const base = prev || effectiveGraph.nodes;
        return base.map(n => n.id === nodeId ? { ...n, x: curX, y: curY } : n);
      });
      isDraggingNode.current = null;
      return;
    }
    if (isDraggingNode.current) { isDraggingNode.current = null; }
  };

  const onNodeDown = (e, nodeId) => {
    e.stopPropagation();
    const node = effectiveGraph.nodes.find(n => n.id === nodeId);
    if (!node) return;
    isDraggingNode.current = { nodeId, sx: e.clientX, sy: e.clientY, ox: node.x, oy: node.y, moved: false, curX: node.x, curY: node.y };
  };
  const onNodeClick = (e, node) => {
    e.stopPropagation();
    if (isDraggingNode.current?.moved) return;

    if (connectFrom) {
      // 연결 완성
      if (connectFrom !== node.id) {
        const curGraph = { nodes: effectiveGraph.nodes, edges: effectiveGraph.edges };
        const exists = curGraph.edges.find(edge => edge.from === connectFrom && edge.to === node.id);
        if (!exists) {
          const newGraph = { ...curGraph, edges: [...curGraph.edges, { id: uid(), from: connectFrom, to: node.id }] };
          updateGraph(newGraph);
        }
      }
      setConnectFrom(null);
    } else {
      const proc = procs.find(p => p.id === node.procId);
      if (!proc) return;
      setSelectedProcId(prev => prev === proc.id ? null : proc.id);
      setEditingNodeId(null);
    }
  };

  // ── 리사이저 드래그
  const onResizerDown = e => {
    e.preventDefault();
    setIsResizing(true);
    resizeStartX.current = e.clientX;
    resizeStartW.current = panelW;
    const onMove = ev => {
      const delta = resizeStartX.current - ev.clientX;
      setPanelW(Math.max(180, Math.min(520, resizeStartW.current + delta)));
    };
    const onUp = () => { setIsResizing(false); window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  // ── 이름 편집 저장
  const saveEdit = async () => {
    if (!editName.trim() || !editingNodeId) { setEditingNodeId(null); return; }
    const node = effectiveGraph.nodes.find(n => n.id === editingNodeId);
    if (node) await onUpdateProcedure(node.procId, { name: editName });
    setEditingNodeId(null);
    notify("절차 이름이 수정되었습니다.");
  };

  // 뷰포트 높이 기반 동적 위젯 높이
  const [widgetH, setWidgetH] = useState(window.innerHeight - 230);
  useEffect(() => {
    const onResize = () => setWidgetH(window.innerHeight - 230);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const WIDGET_H = Math.max(400, widgetH);

  // 노드 바운딩박스 기준으로 pan/zoom을 계산해 화면 중앙에 맞춤
  const fitView = useCallback(() => {
    const nodes = effectiveGraph.nodes;
    if (nodes.length === 0) { setZoom(0.85); setPan({ x: 40, y: 40 }); return; }

    const canvasEl = containerRef.current;
    if (!canvasEl) { setZoom(0.85); setPan({ x: 40, y: 40 }); return; }

    const canvasW = canvasEl.clientWidth - panelW;
    const canvasH = WIDGET_H;
    const PADDING = 40;

    const minX = Math.min(...nodes.map(n => n.x));
    const minY = Math.min(...nodes.map(n => n.y));
    const maxX = Math.max(...nodes.map(n => n.x + NODE_W));
    const maxY = Math.max(...nodes.map(n => n.y + NODE_H));
    const contentW = maxX - minX;
    const contentH = maxY - minY;

    const scaleX = (canvasW - PADDING * 2) / contentW;
    const scaleY = (canvasH - PADDING * 2) / contentH;
    const newZoom = Math.min(Math.max(Math.min(scaleX, scaleY), 0.3), 1.2);

    // 콘텐츠 중앙을 캔버스 중앙에 맞추는 pan 계산
    const newPanX = (canvasW - contentW * newZoom) / 2 - minX * newZoom;
    const newPanY = (canvasH - contentH * newZoom) / 2 - minY * newZoom;

    setZoom(newZoom);
    setPan({ x: newPanX, y: newPanY });
  }, [effectiveGraph.nodes, panelW]);

  // 최초 마운트 & 노드 변경 시 자동 fitView
  useEffect(() => {
    const timer = setTimeout(fitView, 50);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveGraph.nodes.length]);

  // non-passive wheel 이벤트 (React onWheel은 passive라 preventDefault 불가)
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const handler = (e) => {
      e.preventDefault();
      setZoom(z => Math.max(0.3, Math.min(2, z * (e.deltaY > 0 ? 0.92 : 1.09))));
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div style={{
      background: T.card, border: `1px solid ${T.border}`, borderRadius: 14,
      overflow: "hidden",
      ...(fillHeight
        ? { height: "100%", display:"flex", flexDirection:"column" }
        : { marginBottom: 18 })
    }}>
      {/* 헤더 */}
      <div style={{ display:"flex", alignItems:"center", justifyContent: "space-between", padding: "13px 18px", borderBottom: `1px solid ${T.border}`, flexShrink: 0 }}>
        <h3 style={{ color:T.text, fontSize:13, ...SS.w700 }}>📍 프로젝트 흐름</h3>
        <div style={{ display: "flex", gap: 6 }}>
          <button onClick={() => {
            // 자동 정렬: 위상 정렬 기반 계층 배치
            const nodes = effectiveGraph.nodes;
            const edges = effectiveGraph.edges;
            if (nodes.length === 0) return;
            const inDeg = Object.fromEntries(nodes.map(n => [n.id, 0]));
            edges.forEach(e => { if (inDeg[e.to] !== undefined) inDeg[e.to]++; });
            const adj = Object.fromEntries(nodes.map(n => [n.id, []]));
            edges.forEach(e => { if (adj[e.from]) adj[e.from].push(e.to); });
            const layers = {};
            nodes.filter(n => inDeg[n.id] === 0).forEach(n => { layers[n.id] = 0; });
            const q = nodes.filter(n => inDeg[n.id] === 0).map(n => n.id);
            const vis = new Set();
            let qi = [...q];
            while (qi.length > 0) {
              const cur = qi.shift();
              if (vis.has(cur)) continue;
              vis.add(cur);
              (adj[cur] || []).forEach(next => { layers[next] = Math.max(layers[next] || 0, (layers[cur] || 0) + 1); qi.push(next); });
            }
            nodes.forEach(n => { if (layers[n.id] === undefined) layers[n.id] = 0; });
            const layerGroups = {};
            nodes.forEach(n => { const l = layers[n.id] || 0; if (!layerGroups[l]) layerGroups[l] = []; layerGroups[l].push(n.id); });
            const NODE_W2 = 120, NODE_H2 = 50;
            const newNodes = nodes.map(n => {
              const layer = layers[n.id] || 0;
              const group = layerGroups[layer] || [n.id];
              const pos = group.indexOf(n.id);
              return { ...n, x: 40 + layer * (NODE_W2 + 60), y: 60 + pos * (NODE_H2 + 30) - ((group.length - 1) * (NODE_H2 + 30)) / 2 + 150 };
            });
            setLocalNodes(newNodes);
            // 정렬 후 중앙 맞춤 — newNodes로 직접 계산 (state 업데이트 대기 불필요)
            const canvasEl = containerRef.current;
            if (canvasEl && newNodes.length > 0) {
              const cW = canvasEl.clientWidth - panelW;
              const cH = WIDGET_H;
              const PADDING = 40;
              const minX = Math.min(...newNodes.map(n => n.x));
              const minY = Math.min(...newNodes.map(n => n.y));
              const maxX = Math.max(...newNodes.map(n => n.x + NODE_W2));
              const maxY = Math.max(...newNodes.map(n => n.y + NODE_H2));
              const scaleX = (cW - PADDING * 2) / (maxX - minX || 1);
              const scaleY = (cH - PADDING * 2) / (maxY - minY || 1);
              const nz = Math.min(Math.max(Math.min(scaleX, scaleY), 0.3), 1.2);
              setZoom(nz);
              setPan({ x: (cW - (maxX - minX) * nz) / 2 - minX * nz, y: (cH - (maxY - minY) * nz) / 2 - minY * nz });
            }
          }} style={{ padding: "4px 10px", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 6, color: T.textSub, fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>⚡ 정렬</button>
          <button onClick={() => setZoom(z => Math.min(2, z * 1.2))} style={{ width: 26, height: 26, background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 6, color: T.textSub, fontSize: 13, cursor: "pointer", display:"flex", alignItems:"center", justifyContent: "center" }}>+</button>
          <button onClick={() => setZoom(z => Math.max(0.3, z * 0.85))} style={{ width: 26, height: 26, background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 6, color: T.textSub, fontSize: 13, cursor: "pointer", display:"flex", alignItems:"center", justifyContent: "center" }}>−</button>
          <button onClick={fitView} title="화면 맞춤" style={{ width: 26, height: 26, background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 6, color: T.textSub, fontSize: 10, cursor: "pointer", display:"flex", alignItems:"center", justifyContent: "center" }}>⊙</button>
          {selectedProcId && (
            <button onClick={() => setSelectedProcId(null)} style={{ padding: "4px 10px", background: T.surfaceHover, border: `1px solid ${T.border2}`, borderRadius: 6, color: T.textSub, fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>전체 보기 ×</button>
          )}
          {onAddProcedure && !readOnly && (
            <button onClick={async () => {
              const name = prompt("새 절차 이름을 입력하세요:");
              if (name?.trim()) await onAddProcedure(name.trim());
            }} style={{ padding: "4px 10px", background: `${T.accent}15`, border: `1px solid ${T.accent}44`, borderRadius: 6, color: T.accent, fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
              ＋ 절차 추가
            </button>
          )}
        </div>
      </div>

      {/* 본문: 캔버스 + 슬라이드 패널 */}
      <div ref={containerRef} style={{ display: "flex", ...(fillHeight ? { flex: 1, minHeight: 0 } : { height: WIDGET_H }), position: "relative", overflow: "hidden" }}>

        {/* SVG 캔버스 */}
        <div style={{ flex: 1, position: "relative", overflow: "hidden", cursor: isPanning.current ? "grabbing" : "default" }}>
          {/* 격자 */}
          <svg width="100%" height="100%" style={{ position:"absolute", inset:0, pointerEvents:"none" }}>
            <defs>
              <pattern id="dgrid" width={20*zoom} height={20*zoom} patternUnits="userSpaceOnUse" x={pan.x%(20*zoom)} y={pan.y%(20*zoom)}>
                <path d={`M${20*zoom} 0 L0 0 0 ${20*zoom}`} fill="none" stroke={T.border} strokeWidth="0.4" opacity="0.6" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#dgrid)" />
          </svg>

          <svg ref={svgRef} width="100%" height="100%"
            style={{ display:"block", touchAction:"none", userSelect:"none" }}
            onPointerDown={onSVGDown} onPointerMove={onSVGMove} onPointerUp={onSVGUp} onPointerLeave={onSVGUp}>

            <defs>
              <marker id="darr" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto">
                <path d="M0,0 L0,6 L7,3 z" fill={T.textMuted} />
              </marker>
              <marker id="darr-sel" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto">
                <path d="M0,0 L0,6 L7,3 z" fill={T.danger} />
              </marker>
            </defs>

            <g transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>
              {/* 엣지 */}
              {effectiveGraph.edges.map(edge => {
                const fn = effectiveGraph.nodes.find(n => n.id === edge.from);
                const tn = effectiveGraph.nodes.find(n => n.id === edge.to);
                if (!fn || !tn) return null;
                const fx = isDraggingNode.current?.nodeId === fn.id ? isDraggingNode.current.curX : fn.x;
                const fy = isDraggingNode.current?.nodeId === fn.id ? isDraggingNode.current.curY : fn.y;
                const tx = isDraggingNode.current?.nodeId === tn.id ? isDraggingNode.current.curX : tn.x;
                const ty = isDraggingNode.current?.nodeId === tn.id ? isDraggingNode.current.curY : tn.y;
                const p1 = getPortPos({ ...fn, x:fx, y:fy }, "out");
                const p2 = getPortPos({ ...tn, x:tx, y:ty }, "in");
                const mx = (p1.x + p2.x) / 2;
                const my = (p1.y + p2.y) / 2;
                const isEdgeSel = selectedEdgeId === edge.id;
                return (
                  <g key={edge.id}>
                    {/* 투명 히트영역 — 클릭으로 선택 */}
                    <path d={edgePath(p1.x,p1.y,p2.x,p2.y)} fill="none" stroke="transparent" strokeWidth={14} style={{ cursor:"pointer" }}
                      onClick={e => { e.stopPropagation(); setSelectedEdgeId(isEdgeSel ? null : edge.id); setSelectedProcId(null); setConnectFrom(null); }} />
                    <path d={edgePath(p1.x,p1.y,p2.x,p2.y)} fill="none"
                      stroke={isEdgeSel ? T.danger : T.textMuted}
                      strokeWidth={isEdgeSel ? 2.2 : 1.6}
                      strokeDasharray={isEdgeSel ? "6,3" : "none"}
                      markerEnd={isEdgeSel ? "url(#darr-sel)" : "url(#darr)"}
                      style={{ pointerEvents:"none" }} />
                    {/* 선택된 엣지에만 삭제 버튼 표시 (readOnly 아닐 때만) */}
                    {isEdgeSel && !readOnly && (
                      <g onClick={e => { e.stopPropagation(); if (onUpdateFlowGraph) { const newG = { nodes: effectiveGraph.nodes, edges: effectiveGraph.edges.filter(ed => ed.id !== edge.id) }; updateGraph(newG); setSelectedEdgeId(null); } }} style={{ cursor:"pointer" }}>
                        <circle cx={mx} cy={my} r={10} fill={T.danger} />
                        <text x={mx} y={my+1} textAnchor="middle" dominantBaseline="middle" fill="#fff" fontSize={12} fontWeight={700} style={{ userSelect:"none" }}>✕</text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* 노드 */}
              {effectiveGraph.nodes.map(node => {
                const proc = procs.find(p => p.id === node.procId);
                if (!proc) return null;
                const nx = isDraggingNode.current?.nodeId === node.id ? isDraggingNode.current.curX : node.x;
                const ny = isDraggingNode.current?.nodeId === node.id ? isDraggingNode.current.curY : node.y;
                const isSel  = selectedProcId === proc.id;
                const isFrom = connectFrom === node.id;
                const color  = proc.color || T.accent;
                const tasks  = proc.tasks || [];
                const doneT  = tasks.filter(t => t.status === "done").length;
                const pct2   = tasks.length ? Math.round(doneT / tasks.length * 100) : 0;

                return (
                  <g key={node.id}
                    onPointerDown={e => onNodeDown(e, node.id)}
                    onClick={e => onNodeClick(e, node)}
                    style={{ cursor: connectFrom ? (connectFrom === node.id ? "not-allowed" : "crosshair") : "pointer" }}>

                    {/* 선택 후광 */}
                    {isSel && <rect x={nx-4} y={ny-4} width={NODE_W+8} height={NODE_H+8} rx={13} fill={`${color}22`} stroke={color} strokeWidth={2} />}

                    {/* 노드 배경 */}
                    <rect x={nx} y={ny} width={NODE_W} height={NODE_H} rx={10}
                      fill={isSel ? `${color}12` : T.surface}
                      stroke={isSel ? color : T.border2}
                      strokeWidth={isSel ? 2 : 1.5}
                    />

                    {/* 완료율 바 (하단) */}
                    {tasks.length > 0 && (
                      <>
                        <rect x={nx} y={ny+NODE_H-5} width={NODE_W} height={5} rx={0}
                          fill={T.border} style={{ borderRadius:"0 0 10px 10px" }} />
                        <rect x={nx} y={ny+NODE_H-5} width={NODE_W * pct2/100} height={5}
                          fill={pct2===100 ? T.success : color} opacity={0.8} />
                      </>
                    )}

                    {/* 아이콘 + 이름 */}
                    <text x={nx+10} y={ny+NODE_H/2-4} fontSize={14} dominantBaseline="middle" style={{ pointerEvents:"none", userSelect:"none" }}>{proc.icon}</text>
                    {editingNodeId === node.id ? (
                      <foreignObject x={nx+28} y={ny+8} width={NODE_W-36} height={20}>
                        <input autoFocus value={editName}
                          onChange={e => setEditName(e.target.value)}
                          onBlur={saveEdit}
                          onKeyDown={e => e.key==="Enter" && saveEdit()}
                          style={{ width:"100%", fontSize:11, fontWeight:700, color:T.text, background:"transparent", border:"none", borderBottom:`1px solid ${T.accent}`, outline:"none", fontFamily:"inherit" }} />
                      </foreignObject>
                    ) : (
                      <text x={nx+28} y={ny+NODE_H/2-4} fontSize={11} fontWeight={700}
                        fill={isSel ? color : T.text} dominantBaseline="middle"
                        style={{ pointerEvents:"none", userSelect:"none" }}>
                        {proc.name.length > 7 ? proc.name.slice(0,7)+"…" : proc.name}
                      </text>
                    )}
                    {/* 작업 수 */}
                    <text x={nx+28} y={ny+NODE_H/2+10} fontSize={8.5} fill={T.textMuted}
                      style={{ pointerEvents:"none", userSelect:"none" }}>
                      {doneT}/{tasks.length} · {pct2}%
                    </text>

                    {/* 이름 편집 버튼 (선택 시, readOnly 아닐 때만) */}
                    {isSel && !connectFrom && !readOnly && (
                      <g onClick={e => { e.stopPropagation(); setEditingNodeId(node.id); setEditName(proc.name); }}
                        style={{ cursor:"pointer" }}>
                        <circle cx={nx+NODE_W-16} cy={ny+12} r={8} fill={`${T.accent}22`} stroke={T.accent} strokeWidth={1} />
                        <text x={nx+NODE_W-16} y={ny+12} textAnchor="middle" dominantBaseline="middle" fontSize={9} fill={T.accent} style={{ userSelect:"none" }}>✏</text>
                      </g>
                    )}

                    {/* 연결 버튼 (선택 시, readOnly 아닐 때만) */}
                    {isSel && !connectFrom && !readOnly && (
                      <g onClick={e => { e.stopPropagation(); setConnectFrom(node.id); setSelectedProcId(null); }} style={{ cursor:"crosshair" }}>
                        <circle cx={nx + NODE_W} cy={ny + NODE_H/2} r={11} fill={T.accent} opacity={0.9} />
                        <text x={nx + NODE_W} y={ny + NODE_H/2 + 1} textAnchor="middle" dominantBaseline="middle" fill="#fff" fontSize={12} fontWeight={700} style={{ userSelect:"none", pointerEvents:"none" }}>→</text>
                      </g>
                    )}

                    {/* 연결 대기 글로우 */}
                    {isFrom && <rect x={nx-4} y={ny-4} width={NODE_W+8} height={NODE_H+8} rx={13} fill="none" stroke={T.accent} strokeWidth={2} strokeDasharray="6,3" opacity={0.8} />}
                  </g>
                );
              })}
            </g>
          </svg>

          {/* 줌 표시 */}
          <div style={{ position:"absolute", bottom:8, left:10, fontSize:10, color:T.textMuted, background:T.surface, padding:"2px 7px", borderRadius:5, border:`1px solid ${T.border}`, pointerEvents:"none" }}>
            {Math.round(zoom*100)}% · 클릭으로 절차 선택
          </div>
        </div>

        {/* ── 우측 작업 패널 (항상 표시) ── */}
        <div style={{
          width: panelW,
          minWidth: 220,
          flexShrink: 0,
          borderLeft: `1px solid ${T.border}`,
          background: T.surface,
          display: "flex",
          flexDirection: "column",
          position: "relative",
        }}>
          {/* 리사이저 핸들 */}
          <div onMouseDown={onResizerDown}
            style={{ position:"absolute", left:0, top:0, bottom:0, width:5, cursor:"col-resize", zIndex:10, background:"transparent",
              borderLeft: isResizing ? `2px solid ${T.accent}` : `2px solid transparent`,
              transition: "border-color .15s" }}
            onMouseEnter={e => e.currentTarget.style.borderLeftColor = T.accent}
            onMouseLeave={e => { if (!isResizing) e.currentTarget.style.borderLeftColor = "transparent"; }}
          />

          {/* 패널 헤더 */}
          <div style={{ padding:"14px 16px 10px 20px", borderBottom:`1px solid ${T.border}`, flexShrink:0 }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
              <div>
                {selectedProc ? (
                  <>
                    <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                      <span style={{ fontSize:16 }}>{selectedProc.icon}</span>
                      <span style={{ color:T.text, fontSize:13, fontWeight:800 }}>{selectedProc.name}</span>
                    </div>
                    <span style={{ color:T.textMuted, fontSize:10 }}>
                      {selectedProcTasks.filter(t=>t.status==="done").length}/{selectedProcTasks.length} 완료
                    </span>
                  </>
                ) : (
                  <>
                    <span style={{ color:T.text, fontSize:13, fontWeight:800 }}>📋 전체 작업</span>
                    <div style={{ color:T.textMuted, fontSize:10, marginTop:2 }}>
                      {procs.reduce((a,p)=>a+p.tasks.length,0)}개 · 노드 클릭 시 해당 단계만 표시
                    </div>
                  </>
                )}
              </div>
              {selectedProc && (
                <button onClick={() => setSelectedProcId(null)}
                  style={{ width:22, height:22, borderRadius:6, background:T.surfaceHover, border:`1px solid ${T.border2}`, color:T.textSub, fontSize:12, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>×</button>
              )}
            </div>
            {/* 선택된 절차 진행 바 */}
            {selectedProc && selectedProcTasks.length > 0 && (
              <div style={{ marginTop:8, background:T.border, borderRadius:100, height:3, overflow:"hidden" }}>
                <div style={{ width:`${Math.round(selectedProcTasks.filter(t=>t.status==="done").length/selectedProcTasks.length*100)}%`, height:"100%", background:`linear-gradient(90deg,${T.accent},${T.accentSub})`, borderRadius:100, transition:"width .5s" }} />
              </div>
            )}
          </div>

          {/* 작업 목록 (스크롤) */}
          <div style={{ flex:1, overflowY:"auto", padding:"10px 12px 10px 16px" }}>
            {(() => {
              // 표시할 절차 목록: 선택 시 해당 절차만, 아니면 전체
              const displayProcs = selectedProc
                ? [{ proc: selectedProc, tasks: selectedProcTasks }]
                : procs.map(p => ({ proc: p, tasks: project.procedures.find(pr=>pr.id===p.id)?.tasks || [] }));

              const cycle = { todo:"doing", doing:"done", done:"todo" };
              const SC2 = { todo:"#94a3b8", doing:"#f59e0b", done:"#10b981" };
              const ST2 = { todo:"미진행", doing:"진행중", done:"완료" };

              return displayProcs.map(({ proc, tasks }) => (
                <div key={proc.id} style={{ marginBottom: selectedProc ? 0 : 14 }}>
                  {/* 절차 헤더 (전체 보기일 때만) */}
                  {!selectedProc && (
                    <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:6, padding:"4px 0" }}>
                      <span style={{ fontSize:12 }}>{proc.icon}</span>
                      <span style={{ color:T.text, fontSize:11, fontWeight:700 }}>{proc.name}</span>
                      <span style={{ color:T.textMuted, fontSize:10, marginLeft:"auto" }}>
                        {tasks.filter(t=>t.status==="done").length}/{tasks.length}
                      </span>
                    </div>
                  )}
                  {tasks.length === 0 && (
                    <div style={{ padding:"10px 0", textAlign:"center", color:T.textMuted, fontSize:11 }}>작업 없음</div>
                  )}
                  {["todo","doing","done"].map(status => {
                    const stTasks = tasks.filter(t => t.status === status);
                    if (stTasks.length === 0) return null;
                    return (
                      <div key={status} style={{ marginBottom:8 }}>
                        <div style={{ display:"flex", alignItems:"center", gap:4, marginBottom:4 }}>
                          <div style={{ width:5, height:5, borderRadius:"50%", background:SC2[status] }} />
                          <span style={{ color:T.textSub, fontSize:9, fontWeight:700 }}>{ST2[status]} {stTasks.length}</span>
                        </div>
                        <div style={{ display:"flex", flexDirection:"column", gap:4 }}>
                          {stTasks.map(task => {
                            const member = project.members.find(m => m.id === task.memberId);
                            const isOverdue = task.deadline && task.status !== "done" && task.deadline < new Date().toISOString().slice(0,10);
                            return (
                              <div key={task.id} style={{ padding:"8px 10px", background:T.surfaceHover, border:`1px solid ${task.status==="doing" ? T.warn+"44" : task.status==="done" ? T.success+"33" : T.border}`, borderRadius:8 }}>
                                <div style={{ display:"flex", alignItems:"flex-start", gap:6 }}>
                                  <button onClick={() => onTaskChange(proc.id, task.id, { status: cycle[task.status] })}
                                    style={{ width:13, height:13, borderRadius:3, border:`1.5px solid ${SC2[task.status]}`, background:task.status==="done"?SC2[task.status]:"transparent", cursor:"pointer", flexShrink:0, marginTop:2, display:"flex", alignItems:"center", justifyContent:"center" }}>
                                    {task.status==="done" && <SVG d={I.check} size={7} style={{ color:"#fff" }} />}
                                  </button>
                                  <div style={{ flex:1, minWidth:0 }}>
                                    <p onClick={() => onOpenTaskDetail && onOpenTaskDetail(proc.id, task)}
                                      style={{ color:task.status==="done"?T.textMuted:T.text, fontSize:11, fontWeight:600, lineHeight:1.4, textDecoration:task.status==="done"?"line-through":"none", marginBottom:3, cursor:"pointer" }}>
                                      {task.title}
                                    </p>
                                    <div style={{ display:"flex", gap:3, flexWrap:"wrap" }}>
                                      {member && <span style={{ fontSize:9, padding:"1px 5px", borderRadius:100, background:`${T.accent}12`, color:T.accent, fontWeight:600 }}>👤 {member.name}</span>}
                                      {task.deadline && <span style={{ fontSize:9, padding:"1px 4px", borderRadius:100, background:isOverdue?`${T.danger}12`:`${T.warn}10`, color:isOverdue?T.danger:T.warn, fontWeight:600 }}>📅 {task.deadline}</span>}
                                      {(task.files||[]).length>0 && <span style={{ fontSize:9, color:T.textMuted }}>📎{task.files.length}</span>}
                                      {(task.comments||[]).length>0 && <span style={{ fontSize:9, color:T.textMuted }}>💬{task.comments.length}</span>}
                                    </div>
                                  </div>
                                  {!readOnly && onDeleteTask && (
                                    <button onClick={() => onDeleteTask(proc.id, task.id)}
                                      style={{ background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:12, padding:2, flexShrink:0 }}
                                      onMouseEnter={e=>e.currentTarget.style.color=T.danger}
                                      onMouseLeave={e=>e.currentTarget.style.color=T.textMuted}>×</button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                  {/* 작업 추가 버튼 (해당 절차) */}
                  {!readOnly && onAddTask && (
                    panelAdding === proc.id ? (
                      <div style={{ marginTop:6, background:T.surface, border:`1px solid ${T.accent}44`, borderRadius:8, padding:"8px 10px", display:"flex", flexDirection:"column", gap:6 }}>
                        <input autoFocus value={panelNewTitle} onChange={e=>setPanelNewTitle(e.target.value)}
                          onKeyDown={e=>{
                            if(e.key==="Enter"&&!e.nativeEvent.isComposing){
                              onAddTask(proc.id, panelNewTitle.trim()||"제목 없음", panelNewMember||null);
                              setPanelAdding(false); setPanelNewTitle(""); setPanelNewMember("");
                            }
                            if(e.key==="Escape"){setPanelAdding(false);setPanelNewTitle("");setPanelNewMember("");}
                          }}
                          placeholder="작업 이름 (Enter)"
                          style={{ padding:"5px 8px", background:T.surfaceHover, border:`1px solid ${T.accent}`, borderRadius:6, color:T.text, fontSize:10, outline:"none", fontFamily:"inherit" }} />
                        <select value={panelNewMember} onChange={e=>setPanelNewMember(e.target.value)}
                          style={{ padding:"4px 7px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:6, color:T.text, fontSize:10, outline:"none", fontFamily:"inherit" }}>
                          <option value="">👤 담당자 없음</option>
                          {project.members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
                        </select>
                        <div style={{ display:"flex", gap:5 }}>
                          <button onClick={()=>{onAddTask(proc.id,panelNewTitle.trim()||"제목 없음",panelNewMember||null);setPanelAdding(false);setPanelNewTitle("");setPanelNewMember("");}}
                            style={{ flex:1, padding:"4px 0", background:T.accent, border:"none", borderRadius:6, color:"#fff", fontSize:10, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>추가</button>
                          <button onClick={()=>{setPanelAdding(false);setPanelNewTitle("");setPanelNewMember("");}}
                            style={{ padding:"4px 8px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:6, color:T.textSub, fontSize:10, cursor:"pointer", fontFamily:"inherit" }}>취소</button>
                        </div>
                      </div>
                    ) : (
                      <button onClick={()=>{setPanelAdding(proc.id);setPanelNewTitle("");setPanelNewMember("");}}
                        style={{ width:"100%", marginTop:4, padding:"5px 0", background:"transparent", border:`1px dashed ${T.border2}`, borderRadius:7, color:T.textMuted, fontSize:10, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", justifyContent:"center", gap:4 }}>
                        <SVG d={I.plus} size={9} /> 작업 추가
                      </button>
                    )
                  )}
                </div>
              ));
            })()}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── TASKS TAB (칸반 + 상세모달, 피드백 3) ────────────────────────
function TasksTab({ T, project, loginName, onTaskChange, onAddTask, onDeleteTask, onAddProcedure, onUpdateProcedure, onDeleteProcedure, onFileUpload, notify, onUpdateFlowGraph }) {
  const [expanded, setExpanded]         = useState({});
  const [editingPId, setEditingPId]     = useState(null);
  const [editPName, setEditPName]       = useState("");
  const [confirmDelId, setConfirmDelId] = useState(null);
  const [addingTaskId, setAddingTaskId] = useState(null);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskMember, setNewTaskMember] = useState("");
  const [selectedTask, setSelectedTask] = useState(null);
  const [filterMember, setFilterMember] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [taskViewMode, setTaskViewMode] = useState("flow"); // "flow" | "gantt"

  const savePName = async id => {
    if (!editPName.trim()) { setEditingPId(null); return; }
    await onUpdateProcedure(id, { name: editPName }); setEditingPId(null); notify("수정되었습니다.");
  };

  // 필터링된 태스크
  const getFilteredTasks = (tasks) => tasks.filter(t => {
    if (filterMember && t.memberId !== filterMember) return false;
    if (filterStatus && t.status !== filterStatus) return false;
    return true;
  });

  return (
    <div>
      {/* 작업 상세 모달 */}
      {selectedTask && (
        <TaskDetailModal T={T} task={selectedTask.task} members={project.members}
          loginName={loginName}
          onClose={() => setSelectedTask(null)}
          onChange={ch => { onTaskChange(selectedTask.procId, selectedTask.task.id, ch); setSelectedTask(prev => ({ ...prev, task: { ...prev.task, ...ch } })); }}
          onFileUpload={files => onFileUpload(selectedTask.procId, selectedTask.task, files).then(newFiles => setSelectedTask(prev => ({ ...prev, task: { ...prev.task, files: newFiles } })))} />
      )}

      {/* 뷰 탭 */}
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16 }}>
        <div style={{ display:"flex", background:T.surfaceHover, borderRadius:9, padding:3, border:`1px solid ${T.border2}` }}>
          {[["flow","🔀 흐름도"],["gantt","📊 간트차트"]].map(([id,label])=>(
            <button key={id} onClick={()=>setTaskViewMode(id)}
              style={{ padding:"5px 16px", borderRadius:7, border:"none", background:taskViewMode===id?T.surface:"transparent", color:taskViewMode===id?T.accent:T.textSub, fontSize:12, fontWeight:taskViewMode===id?700:400, cursor:"pointer", fontFamily:"inherit", transition:"all .15s", boxShadow:taskViewMode===id?`0 1px 4px rgba(0,0,0,.1)`:"none" }}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 프로젝트 흐름도 */}
      {taskViewMode === "flow" && (
        <>
          <DashFlowWidget T={T} project={project}
            onUpdateProcedure={onUpdateProcedure}
            onDeleteProcedure={onDeleteProcedure}
            onTaskChange={onTaskChange}
            onAddTask={onAddTask}
            onDeleteTask={onDeleteTask}
            onUpdateFlowGraph={onUpdateFlowGraph}
            onFileUpload={onFileUpload}
            onAddProcedure={onAddProcedure}
            loginName={loginName}
            onOpenTaskDetail={(procId, task) => setSelectedTask({ procId, task })}
            notify={notify}
            readOnly={false} />
          <div style={{ marginTop:14, padding:"10px 16px", background:`${T.accent}08`, border:`1px solid ${T.accent}22`, borderRadius:10 }}>
            <p style={{ color:T.textSub, fontSize:11 }}>💡 <strong>절차 노드를 클릭</strong>하면 해당 단계의 작업을 관리할 수 있습니다.</p>
          </div>
        </>
      )}

      {/* 간트 차트 */}
      {taskViewMode === "gantt" && (
        <GanttEmbedded T={T} project={project} onTaskChange={onTaskChange} onAddTask={onAddTask} />
      )}
    </div>
  );
}

// ─── TASK CARD (칸반용) ─────────────────────────────────────
function TaskCard({ T, task, members, onClick, onChange, onDelete, isOwner = false }) {
  const fCount = (task.files || []).length;
  const cCount = (task.comments || []).length;
  const isOverdue = task.deadline && task.status !== "done" && new Date(task.deadline) < new Date();
  const isLocked = !!task.locked;

  return (
    <div onClick={!isLocked ? onClick : undefined} style={{ background: T.surface, border: `1px solid ${isLocked ? T.warn+"66" : task.status === "doing" ? T.warn + "55" : task.status === "done" ? T.success + "44" : T.border}`, borderRadius: 9, padding: "10px 11px", cursor: isLocked ? "not-allowed" : "pointer", transition: "all .15s", opacity: isLocked ? 0.8 : 1 }}
      onMouseEnter={e => { if (!isLocked) { e.currentTarget.style.borderColor = T.accent; e.currentTarget.style.boxShadow = `0 0 0 2px ${T.accent}22`; } }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = isLocked ? T.warn+"66" : task.status === "doing" ? T.warn + "55" : task.status === "done" ? T.success + "44" : T.border; e.currentTarget.style.boxShadow = "none"; }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 7, marginBottom: 7 }}>
        <button onClick={e => { e.stopPropagation(); if (!isLocked) { const cycle = { todo: "doing", doing: "done", done: "todo" }; onChange({ status: cycle[task.status] }); } }}
          disabled={isLocked}
          style={{ width: 14, height: 14, borderRadius: 4, flexShrink: 0, cursor: isLocked ? "not-allowed" : "pointer", border: `1.5px solid ${SC[task.status]}`, background: task.status === "done" ? SC[task.status] : "transparent", display:"flex", alignItems:"center", justifyContent: "center", marginTop: 2 }}>
          {task.status === "done" && <SVG d={I.check} size={8} style={{ color: "#fff" }} />}
        </button>
        <span style={{ flex: 1, color: task.status === "done" ? T.textMuted : T.text, fontSize: 11, fontWeight: 600, lineHeight: 1.4, textDecoration: task.status === "done" ? "line-through" : "none" }}>{task.title}</span>
        {/* 잠금 버튼 (팀장 전용) */}
        {isOwner && (
          <button onClick={e => { e.stopPropagation(); onChange({ locked: !isLocked }); }}
            title={isLocked ? "잠금 해제" : "팀원 잠금"}
            style={{ background: "none", border: "none", color: isLocked ? T.warn : T.textMuted, cursor: "pointer", padding: 1, flexShrink: 0, fontSize: 11 }}
            onMouseEnter={e => { e.stopPropagation(); e.currentTarget.style.color = T.warn; }}
            onMouseLeave={e => e.currentTarget.style.color = isLocked ? T.warn : T.textMuted}>
            {isLocked ? "🔒" : "🔓"}
          </button>
        )}
        <button onClick={e => { e.stopPropagation(); onDelete(); }} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", padding: 1, flexShrink: 0 }} onMouseEnter={e => { e.stopPropagation(); e.currentTarget.style.color = T.danger; }} onMouseLeave={e => e.currentTarget.style.color = T.textMuted}><SVG d={I.trash} size={10} /></button>
      </div>
      {/* 메타 행 */}
      <div style={{ display:"flex", alignItems:"center", gap: 5, flexWrap: "wrap" }}>
        {isLocked && <span style={{ fontSize: 9, padding: "1px 5px", borderRadius: 100, background: `${T.warn}15`, color: T.warn, fontWeight: 700 }}>🔒 잠금</span>}
        {task.memberId && (() => {
          const member = members.find(m => m.id === task.memberId);
          const mr = member?.memberRoles || {};
          const isLead = !!mr.lead;
          const hasRole = !!(mr.lead || mr.support1 || mr.support2);
          return (
            <>
              <span style={{ fontSize: 9, padding: "1px 5px", borderRadius: 100, background: `${T.accent}15`, color: T.accent, fontWeight: 600 }}>
                {member?.name || "미할당"}
              </span>
              {hasRole && (
                <span style={{ fontSize: 9, padding: "1px 5px", borderRadius: 100, background: isLead ? `${T.accent}18` : `${T.success}15`, color: isLead ? T.accent : T.success, fontWeight: 700, border: `1px solid ${isLead ? T.accent : T.success}33` }}>
                  {isLead ? "🌟 리드" : "🤝 서포트"}
                </span>
              )}
            </>
          );
        })()}
        {task.deadline && (
          <span style={{ fontSize: 9, padding: "1px 5px", borderRadius: 100, background: isOverdue ? `${T.danger}15` : `${T.warn}12`, color: isOverdue ? T.danger : T.warn, fontWeight: 600 }}>
            📅 {task.deadline}
          </span>
        )}
        {fCount > 0 && <span style={{ fontSize: 9, color: T.textMuted }}>📎 {fCount}</span>}
        {cCount > 0 && <span style={{ fontSize: 9, color: T.textMuted }}>💬 {cCount}</span>}
      </div>
    </div>
  );
}

// ─── CALENDAR TAB ─────────────────────────────────────────────────
// ─── 공통 달력 유틸 ──────────────────────────────────────────
function parseLocal(s) {
  const [y,m,d] = s.split("-").map(Number);
  return new Date(y, m-1, d);
}
function toKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

// ── 레인 배정 함수 (week 단위, 각 이벤트가 시작~끝까지 같은 레인 유지)
function assignLanes(items, monthKeys, firstDay) {
  if (!monthKeys.length) return {};

  const getWeekRow = (key) => {
    const day = parseLocal(key).getDate();
    return Math.floor((firstDay + day - 1) / 7);
  };

  const weekRows = Math.ceil((firstDay + monthKeys.length) / 7);
  // laneOccupied[row] = { [laneIdx]: endKey }
  const laneOccupied = Array.from({length: weekRows}, () => ({}));

  const itemLane = {}; // id → { rowIdx: laneIdx }

  // 시작일 순으로 정렬 (같으면 긴 것 먼저 — 더 안정적인 레인 배정)
  const sorted = [...items].sort((a,b) => {
    const sc = (a._start||"").localeCompare(b._start||"");
    if (sc !== 0) return sc;
    return (b._end||b._start||"").localeCompare(a._end||a._start||"");
  });

  sorted.forEach(item => {
    if (!item._start) return;
    const sClamp = item._start < monthKeys[0] ? monthKeys[0] : item._start;
    const eClamp = (item._end||item._start) > monthKeys[monthKeys.length-1]
      ? monthKeys[monthKeys.length-1]
      : (item._end||item._start);
    if (sClamp > eClamp) return;

    const startRow = getWeekRow(sClamp);
    const endRow   = getWeekRow(eClamp);
    itemLane[item.id] = {};

    for (let row = startRow; row <= endRow; row++) {
      // 첫 번째 주의 레인을 결정 → 이후 주도 같은 레인 번호 사용
      const preferredLane = row === startRow ? undefined : itemLane[item.id][startRow];
      let lane = preferredLane !== undefined ? preferredLane : 0;

      if (preferredLane === undefined) {
        // startRow: 비어있는 가장 작은 레인 찾기
        while (true) {
          const occ = laneOccupied[row][lane];
          if (occ === undefined || occ < sClamp) break;
          lane++;
        }
      } else {
        // 이후 row: 같은 레인 번호 강제 사용. 그 레인이 차있으면 밀기
        while (true) {
          const occ = laneOccupied[row][lane];
          if (occ === undefined || occ < sClamp) break;
          lane++; // 같은 번호가 막혀 있으면 다음 레인으로
        }
      }

      laneOccupied[row][lane] = eClamp;
      itemLane[item.id][row] = lane;
    }
  });

  return itemLane;
}

// ── 날짜별 이벤트 맵 생성 (lane 포함)
function buildEventsByDate(items, monthKeys, firstDay) {
  const itemLane = assignLanes(items, monthKeys, firstDay);
  const getWeekRow = (key) => {
    const day = parseLocal(key).getDate();
    return Math.floor((firstDay + day - 1) / 7);
  };

  const eventsByDate = {};
  items.forEach(item => {
    if (!item._start) return;
    const sKey = item._start < monthKeys[0] ? monthKeys[0] : item._start;
    const eKey = (item._end||item._start) > monthKeys[monthKeys.length-1]
      ? monthKeys[monthKeys.length-1] : (item._end||item._start);
    if (sKey > eKey) return;

    const s = parseLocal(sKey), e = parseLocal(eKey);
    for (let d = new Date(s); d <= e; d.setDate(d.getDate()+1)) {
      const key = toKey(d);
      if (key < monthKeys[0] || key > monthKeys[monthKeys.length-1]) continue;
      if (!eventsByDate[key]) eventsByDate[key] = [];
      const row  = getWeekRow(key);
      const lane = itemLane[item.id]?.[row] ?? 99;
      eventsByDate[key].push({
        ...item,
        _isStart: key === item._start,
        _isEnd:   key === (item._end||item._start),
        _lane:    lane,
      });
    }
  });

  // 각 날짜의 이벤트를 lane 순 정렬
  Object.keys(eventsByDate).forEach(key => {
    eventsByDate[key].sort((a,b) => a._lane - b._lane);
  });
  return eventsByDate;
}

// ── 달력 셀 내 이벤트 바 렌더러 (lane 고정)
function CalEventBars({ T, dayEvs, onClickTask, onClickEvent, maxLanes = 3 }) {
  const visible = [];
  const maxLane = dayEvs.length > 0 ? Math.max(...dayEvs.map(e=>e._lane)) : -1;
  let overflow = 0;

  for (let lane = 0; lane <= Math.min(maxLane, maxLanes-1); lane++) {
    const ev = dayEvs.find(e => e._lane === lane);
    if (!ev) {
      // 빈 레인 — 고정 높이 spacer
      visible.push(<div key={`gap_${lane}`} style={{ height:16, marginBottom:1 }} />);
      continue;
    }
    const color = ev._type==="task" ? (ev.procColor||"#6366f1") : (ev.color||"#6366f1");
    const { _isStart: isStart, _isEnd: isEnd } = ev;
    visible.push(
      <div key={`${ev.id}_${lane}`}
        onClick={e => { e.stopPropagation(); ev._type==="task" ? onClickTask(ev) : onClickEvent(ev); }}
        title={ev.title}
        style={{
          height: 16, marginBottom: 1,
          fontSize: 9, lineHeight: "16px",
          overflow: "hidden", whiteSpace: "nowrap",
          cursor: "pointer",
          // 시작: 왼쪽 여백+둥글+왼쪽 보더 / 중간: 양쪽 패딩 0으로 셀 꽉 채움 / 끝: 오른쪽 둥글
          background: `${color}25`,
          color,
          fontWeight: isStart ? 700 : 400,
          // overflow:hidden 셀 내에서 잘리지 않도록 margin 제거, 셀 꽉 채우기
          marginLeft:  isStart ? 1 : 0,
          marginRight: isEnd   ? 1 : 0,
          paddingLeft: isStart ? 5 : 2,
          paddingRight: 2,
          borderRadius: isStart && isEnd ? 4 : isStart ? "4px 0 0 4px" : isEnd ? "0 4px 4px 0" : 0,
          borderLeft:  isStart ? `2px solid ${color}` : "none",
          borderTop:   `1px solid ${color}33`,
          borderBottom:`1px solid ${color}33`,
          borderRight: isEnd ? `1px solid ${color}55` : "none",
          textOverflow: "ellipsis",
        }}>
        {isStart ? (ev._type==="task" ? `▶ ${ev.title}` : `📌 ${ev.title}`) : ""}
      </div>
    );
  }

  overflow = dayEvs.filter(e => e._lane >= maxLanes).length;
  if (overflow > 0) {
    visible.push(<div key="ov" style={{ fontSize:9, color:"#94a3b8", paddingLeft:3 }}>+{overflow}</div>);
  }

  return <>{visible}</>;
}

// ── 공통 달력 뼈대
function CalGrid({ T, viewYear, viewMonth, eventsByDate, onDayClick, onPlusClick, todayStr, selectedDay }) {
  const WEEKDAYS = ["일","월","화","수","목","금","토"];
  const firstDay   = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth= new Date(viewYear, viewMonth+1, 0).getDate();
  const cells = [];
  for (let i=0; i<firstDay; i++) cells.push(null);
  for (let d=1; d<=daysInMonth; d++) cells.push(d);
  while (cells.length%7!==0) cells.push(null);

  return (
    <div style={{ flex:1, background:"transparent", border:`1px solid ${T.border}`, borderRadius:12, overflow:"hidden", display:"flex", flexDirection:"column" }}>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", borderBottom:`1px solid ${T.border}` }}>
        {WEEKDAYS.map((d,i)=>(
          <div key={d} style={{ padding:"9px 0", textAlign:"center", fontSize:12, fontWeight:700, color:i===0?"#ef4444":i===6?"#3b82f6":T.textSub }}>{d}</div>
        ))}
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", flex:1 }}>
        {cells.map((d,i)=>{
          if (!d) return <div key={`e${i}`} style={{ borderRight:`1px solid ${T.border}`, borderBottom:`1px solid ${T.border}`, background:T.surfaceHover+"33" }} />;
          const dayKey = `${viewYear}-${String(viewMonth+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
          const dayEvs = eventsByDate[dayKey] || [];
          const isToday = dayKey === todayStr;
          const isSel   = selectedDay === d;
          const dow     = (firstDay + d - 1) % 7;
          return (
            <div key={d} onClick={()=>onDayClick(d)}
              style={{ borderRight:`1px solid ${T.border}`, borderBottom:`1px solid ${T.border}`, padding:"4px 0 4px 0", cursor:"pointer", minHeight:88, overflow:"hidden", background:isSel?`${T.accent}10`:isToday?`${T.accent}06`:"transparent" }}
              onMouseEnter={e=>{ if(!isSel) e.currentTarget.style.background=T.surfaceHover; }}
              onMouseLeave={e=>{ e.currentTarget.style.background=isSel?`${T.accent}10`:isToday?`${T.accent}06`:"transparent"; }}>
              <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:2, paddingLeft:3, paddingRight:3 }}>
                <span style={{ width:20,height:20,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:isToday?800:500,background:isToday?T.accent:"transparent",color:isToday?"#fff":dow===0?"#ef4444":dow===6?"#3b82f6":T.text }}>{d}</span>
                <button onClick={e=>{e.stopPropagation();onPlusClick(d);}} style={{ width:14,height:14,borderRadius:"50%",background:T.accent,border:"none",color:"#fff",fontSize:10,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",opacity:0.55 }}
                  onMouseEnter={e=>{e.stopPropagation();e.currentTarget.style.opacity="1";}} onMouseLeave={e=>e.currentTarget.style.opacity="0.55"}>+</button>
              </div>
              <CalEventBars T={T} dayEvs={dayEvs} onClickTask={()=>{}} onClickEvent={()=>{}} maxLanes={3} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────
// CalendarTab: "스케줄" 탭 — 일반 일정 캘린더(기본) + 작업 캘린더 전환
// ──────────────────────────────────────────────────────────────────
function CalendarTab({ T, project, onTaskChange, onAddTask, isOwner = false }) {
  const today    = new Date();
  const todayStr = today.toISOString().slice(0,10);

  // 필터: "all" | "event" | "task"
  const [filter, setFilter] = useState("all");
  const [viewYear,  setViewYear]  = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDay, setSelectedDay] = useState(null);
  const [detailTask,  setDetailTask]  = useState(null);
  const [detailEvent, setDetailEvent] = useState(null);

  // 일반 일정 저장소 (localStorage, 작업과 완전 별도)
  const GEN_KEY = `cal_events_${project.id}`;
  const [genEvents, setGenEvents] = useState(() => {
    try { return JSON.parse(localStorage.getItem(GEN_KEY)||"[]"); } catch { return []; }
  });
  const saveGenEvents = evs => { setGenEvents(evs); try { localStorage.setItem(GEN_KEY, JSON.stringify(evs)); } catch {} };

  // 추가 모달 상태
  const [showAdd,    setShowAdd]    = useState(false);
  const [addMode,    setAddMode]    = useState("event"); // "event" | "task"
  const [addTitle,   setAddTitle]   = useState("");
  const [addStart,   setAddStart]   = useState("");
  const [addEnd,     setAddEnd]     = useState("");
  const [addColor,   setAddColor]   = useState("#6366f1");
  const [addProc,    setAddProc]    = useState(project.procedures[0]?.id || "");
  const [addMember,  setAddMember]  = useState("");
  const [addErr,     setAddErr]     = useState("");
  const [addLoading, setAddLoading] = useState(false);

  const openAdd = (day) => {
    const k = `${viewYear}-${String(viewMonth+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
    setAddStart(k); setAddEnd(k); setAddTitle(""); setAddErr("");
    setAddProc(project.procedures[0]?.id || ""); setAddMember("");
    setShowAdd(true);
  };

  const doAdd = async () => {
    if (!addTitle.trim()) { setAddErr("제목을 입력해주세요."); return; }
    if (!addStart)        { setAddErr("시작일을 선택해주세요."); return; }
    if (!addEnd)          { setAddErr("마감일을 선택해주세요."); return; }
    if (addEnd < addStart){ setAddErr("마감일은 시작일 이후여야 합니다."); return; }
    setAddLoading(true);
    try {
      if (addMode === "task") {
        const procId = addProc || project.procedures[0]?.id;
        if (!procId) { setAddErr("절차를 선택해주세요."); return; }
        await onAddTask(procId, addTitle.trim(), addMember||null, addStart, addEnd);
        setShowAdd(false);
      } else {
        saveGenEvents([...genEvents, {
          id: `ev_${Date.now()}`, title: addTitle.trim(),
          start: addStart, end: addEnd, color: addColor, type:"event",
        }]);
        setShowAdd(false);
      }
    } catch(e) { setAddErr(e.message||"추가 실패"); }
    finally { setAddLoading(false); }
  };

  // 달력 계산
  const firstDay    = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth+1, 0).getDate();
  const monthKeys   = [];
  for (let d=1; d<=daysInMonth; d++)
    monthKeys.push(`${viewYear}-${String(viewMonth+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`);

  const eventItems = genEvents.map(ev => ({ ...ev, _type:"event", _start:ev.start, _end:ev.end||ev.start }));
  const taskItems  = project.procedures.flatMap(proc =>
    proc.tasks.map(t => ({
      ...t, procName:proc.name, procIcon:proc.icon, procId:proc.id, procColor:proc.color||"#6366f1",
      _type:"task",
      _start: t.startDate?.slice(0,10) || t.deadline?.slice(0,10),
      _end:   t.deadline?.slice(0,10)  || t.startDate?.slice(0,10),
    }))
  ).filter(t => t._start);

  const activeItems  = filter==="event" ? eventItems : filter==="task" ? taskItems : [...eventItems, ...taskItems];
  const eventsByDate = buildEventsByDate(activeItems, monthKeys, firstDay);

  const selKey = selectedDay ? `${viewYear}-${String(viewMonth+1).padStart(2,"0")}-${String(selectedDay).padStart(2,"0")}` : null;
  const selEvs = selKey ? (eventsByDate[selKey]||[]) : [];
  const SC = { todo:"#94a3b8", doing:"#f59e0b", done:"#10b981" };

  const prevMonth = () => { if(viewMonth===0){setViewYear(y=>y-1);setViewMonth(11);}else setViewMonth(m=>m-1); };
  const nextMonth = () => { if(viewMonth===11){setViewYear(y=>y+1);setViewMonth(0);}else setViewMonth(m=>m+1); };

  const WEEKDAYS = ["일","월","화","수","목","금","토"];
  const cells = [];
  for (let i=0; i<firstDay; i++) cells.push(null);
  for (let d=1; d<=daysInMonth; d++) cells.push(d);
  while (cells.length%7!==0) cells.push(null);

  return (
    <div>
      {/* 헤더 */}
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16, flexWrap:"wrap", gap:10 }}>
        <div>
          <h1 style={{ color:T.text, fontSize:22, fontWeight:800, marginBottom:2 }}>🗓 스케줄 캘린더</h1>
          <p style={{ color:T.textSub, fontSize:12 }}>작업과 일반 일정을 함께 확인하고 관리하세요.</p>
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
          {/* 필터 탭 */}
          <div style={{ display:"flex", background:T.surfaceHover, borderRadius:9, padding:3, border:`1px solid ${T.border2}` }}>
            {[["all","🗓 전체"],["task","✅ 작업만"],["event","📌 일정만"]].map(([f,label])=>(
              <button key={f} onClick={()=>{ setFilter(f); setSelectedDay(null); }}
                style={{ padding:"5px 11px", borderRadius:7, border:"none", background:filter===f?T.surface:"transparent", color:filter===f?T.accent:T.textSub, fontSize:11, fontWeight:filter===f?700:400, cursor:"pointer", fontFamily:"inherit", whiteSpace:"nowrap" }}>
                {label}
              </button>
            ))}
          </div>
          {/* 월 네비 */}
          <button onClick={prevMonth} style={{ width:29,height:29,borderRadius:8,background:T.surfaceHover,border:`1px solid ${T.border2}`,color:T.textSub,fontSize:14,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center" }}>‹</button>
          <span style={{ color:T.text, fontSize:14, fontWeight:700, minWidth:88, textAlign:"center" }}>{viewYear}년 {viewMonth+1}월</span>
          <button onClick={nextMonth} style={{ width:29,height:29,borderRadius:8,background:T.surfaceHover,border:`1px solid ${T.border2}`,color:T.textSub,fontSize:14,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center" }}>›</button>
          <button onClick={()=>{ setViewYear(today.getFullYear()); setViewMonth(today.getMonth()); setSelectedDay(today.getDate()); }}
            style={{ padding:"5px 10px",background:`${T.accent}15`,border:`1px solid ${T.accent}44`,borderRadius:8,color:T.accent,fontSize:11,fontWeight:700,cursor:"pointer",fontFamily:"inherit" }}>오늘</button>
        </div>
      </div>

      {/* 달력 + 우측 패널 */}
      <div style={{ display:"flex", gap:14, minHeight:0 }}>
        {/* 달력 그리드 */}
        <div style={{ flex:1, border:`1px solid ${T.border}`, borderRadius:12, overflow:"hidden", background:T.card }}>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", borderBottom:`1px solid ${T.border}` }}>
            {WEEKDAYS.map((d,i)=>(
              <div key={d} style={{ padding:"9px 0", textAlign:"center", fontSize:12, fontWeight:700, color:i===0?"#ef4444":i===6?"#3b82f6":T.textSub }}>{d}</div>
            ))}
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)" }}>
            {cells.map((d,ci)=>{
              if (!d) return <div key={`e${ci}`} style={{ borderRight:`1px solid ${T.border}`, borderBottom:`1px solid ${T.border}`, background:T.surfaceHover+"33", minHeight:88 }} />;
              const dayKey = `${viewYear}-${String(viewMonth+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
              const dayEvs = eventsByDate[dayKey]||[];
              const isToday= dayKey===todayStr;
              const isSel  = selectedDay===d;
              const dow    = (firstDay+d-1)%7;
              return (
                <div key={d} onClick={()=>setSelectedDay(isSel?null:d)}
                  style={{ borderRight:`1px solid ${T.border}`, borderBottom:`1px solid ${T.border}`, padding:"4px 0", cursor:"pointer", minHeight:88, overflow:"hidden", background:isSel?`${T.accent}10`:isToday?`${T.accent}06`:"transparent" }}
                  onMouseEnter={e=>{ if(!isSel) e.currentTarget.style.background=T.surfaceHover; }}
                  onMouseLeave={e=>{ e.currentTarget.style.background=isSel?`${T.accent}10`:isToday?`${T.accent}06`:"transparent"; }}>
                  <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:2, paddingLeft:3, paddingRight:3 }}>
                    <span style={{ width:20,height:20,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:isToday?800:500,background:isToday?T.accent:"transparent",color:isToday?"#fff":dow===0?"#ef4444":dow===6?"#3b82f6":T.text }}>{d}</span>
                    <button onClick={e=>{e.stopPropagation();openAdd(d);}}
                      style={{ width:14,height:14,borderRadius:"50%",background:T.accent,border:"none",color:"#fff",fontSize:10,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",opacity:0.55 }}
                      onMouseEnter={e=>{e.stopPropagation();e.currentTarget.style.opacity="1";}} onMouseLeave={e=>e.currentTarget.style.opacity="0.55"}>+</button>
                  </div>
                  <CalEventBars T={T} dayEvs={dayEvs} onClickTask={ev=>setDetailTask(ev)} onClickEvent={ev=>setDetailEvent(ev)} maxLanes={3} />
                </div>
              );
            })}
          </div>
        </div>

        {/* 우측 패널 */}
        {selectedDay && (
          <div style={{ width:250, flexShrink:0, background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:13, overflowY:"auto", maxHeight:"75vh", display:"flex", flexDirection:"column", gap:6 }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:4 }}>
              <p style={{ color:T.text, fontSize:12, fontWeight:700 }}>{viewMonth+1}/{selectedDay} · {selEvs.length}개</p>
              <button onClick={()=>openAdd(selectedDay)}
                style={{ padding:"3px 8px", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:7, color:"#fff", fontSize:10, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>+ 추가</button>
            </div>
            {selEvs.length===0 ? (
              <p style={{ color:T.textMuted, fontSize:11, textAlign:"center", marginTop:20 }}>일정이 없습니다</p>
            ) : selEvs.map((ev,i) => {
              const isTask = ev._type==="task";
              const color  = isTask ? (ev.procColor||T.accent) : (ev.color||T.accent);
              return (
                <div key={`${ev.id}${i}`} onClick={()=>isTask?setDetailTask(ev):setDetailEvent(ev)}
                  style={{ padding:"8px 10px", background:T.surface, border:`1px solid ${color}44`, borderRadius:8, cursor:"pointer", borderLeft:`3px solid ${color}` }}
                  onMouseEnter={e=>e.currentTarget.style.background=T.surfaceHover}
                  onMouseLeave={e=>e.currentTarget.style.background=T.surface}>
                  <div style={{ display:"flex", alignItems:"center", gap:4, marginBottom:2 }}>
                    <span style={{ fontSize:10 }}>{isTask?(ev.procIcon||"📋"):"📌"}</span>
                    <span style={{ fontSize:9, color:T.textMuted }}>{isTask?ev.procName:"일반 일정"}</span>
                    {isTask && <span style={{ marginLeft:"auto", fontSize:8, padding:"1px 4px", borderRadius:100, background:`${SC[ev.status]||"#94a3b8"}18`, color:SC[ev.status]||"#94a3b8", fontWeight:700 }}>
                      {ev.status==="todo"?"미진행":ev.status==="doing"?"진행중":"완료"}</span>}
                    {!isTask && <button onClick={e=>{e.stopPropagation();saveGenEvents(genEvents.filter(g=>g.id!==ev.id));}} style={{ marginLeft:"auto", background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:12 }}>×</button>}
                  </div>
                  <p style={{ color:T.text, fontSize:11, fontWeight:600, textDecoration:ev.status==="done"?"line-through":"none" }}>{ev.title}</p>
                  <p style={{ color:T.textMuted, fontSize:9, marginTop:1 }}>
                    {isTask?`${ev.startDate?.slice(0,10)||""} ~ ${ev.deadline?.slice(0,10)||""}`:`${ev.start} ~ ${ev.end}`}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── 일정 추가 모달 (일반 일정 + 작업 선택) */}
      {showAdd && (
        <div onClick={()=>setShowAdd(false)} style={{ position:"fixed", inset:0, zIndex:500, background:"rgba(0,0,0,.5)", display:"flex", alignItems:"center", justifyContent:"center" }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:16, padding:26, width:420, boxShadow:"0 16px 60px rgba(0,0,0,.3)" }}>
            <h3 style={{ color:T.text, fontSize:15, fontWeight:800, marginBottom:14 }}>📅 일정 추가</h3>
            {/* 종류 선택 탭 */}
            <div style={{ display:"flex", gap:8, marginBottom:16 }}>
              {[["event","📌 일반 일정"],["task","✅ 작업"]].map(([m,label])=>(
                <button key={m} onClick={()=>{ setAddMode(m); setAddErr(""); }}
                  style={{ flex:1, padding:"9px 0", borderRadius:9, border:`2px solid ${addMode===m?T.accent:T.border2}`, background:addMode===m?`${T.accent}12`:"transparent", color:addMode===m?T.accent:T.textSub, fontSize:13, fontWeight:addMode===m?700:400, cursor:"pointer", fontFamily:"inherit" }}>
                  {label}
                </button>
              ))}
            </div>
            {addMode==="event" && <p style={{ color:T.textMuted, fontSize:11, marginBottom:12 }}>정기회의, 행사 등 캘린더에만 표시되는 일정입니다.</p>}
            {addMode==="task" && <p style={{ color:T.textMuted, fontSize:11, marginBottom:12 }}>절차에 작업을 추가합니다. 시작일·마감일이 캘린더에 표시됩니다.</p>}
            {/* 제목 */}
            <label style={{ display:"block", color:T.textSub, fontSize:11, fontWeight:700, marginBottom:4 }}>제목 *</label>
            <input autoFocus value={addTitle} onChange={e=>{setAddTitle(e.target.value);setAddErr("");}}
              placeholder={addMode==="event"?"예: 정기회의, 중간 발표":"작업 제목"}
              onKeyDown={e=>e.key==="Enter"&&doAdd()}
              style={{ width:"100%", padding:"9px 12px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8, color:T.text, fontSize:13, outline:"none", fontFamily:"inherit", boxSizing:"border-box", marginBottom:12 }} />
            {/* 시작일·마감일 */}
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:12 }}>
              <div>
                <label style={{ display:"block", color:T.textSub, fontSize:11, fontWeight:700, marginBottom:4 }}>시작일 *</label>
                <input type="date" value={addStart} onChange={e=>{setAddStart(e.target.value);setAddErr("");}}
                  style={{ width:"100%", padding:"8px 10px", background:T.surfaceHover, border:`1px solid ${addErr&&!addStart?T.danger:T.border2}`, borderRadius:8, color:T.text, fontSize:12, outline:"none", fontFamily:"inherit", boxSizing:"border-box" }} />
              </div>
              <div>
                <label style={{ display:"block", color:T.textSub, fontSize:11, fontWeight:700, marginBottom:4 }}>마감일 *</label>
                <input type="date" value={addEnd} min={addStart} onChange={e=>{setAddEnd(e.target.value);setAddErr("");}}
                  style={{ width:"100%", padding:"8px 10px", background:T.surfaceHover, border:`1px solid ${addErr&&!addEnd?T.danger:T.border2}`, borderRadius:8, color:T.text, fontSize:12, outline:"none", fontFamily:"inherit", boxSizing:"border-box" }} />
              </div>
            </div>
            {/* 작업 전용 옵션 */}
            {addMode==="task" && (<>
              <label style={{ display:"block", color:T.textSub, fontSize:11, fontWeight:700, marginBottom:4 }}>절차 선택</label>
              <select value={addProc} onChange={e=>setAddProc(e.target.value)}
                style={{ width:"100%", padding:"8px 10px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8, color:T.text, fontSize:12, outline:"none", fontFamily:"inherit", boxSizing:"border-box", marginBottom:10 }}>
                {project.procedures.map(p=><option key={p.id} value={p.id}>{p.icon||"📋"} {p.name}</option>)}
              </select>
              <label style={{ display:"block", color:T.textSub, fontSize:11, fontWeight:700, marginBottom:4 }}>담당자</label>
              <select value={addMember} onChange={e=>setAddMember(e.target.value)}
                style={{ width:"100%", padding:"8px 10px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:8, color:T.text, fontSize:12, outline:"none", fontFamily:"inherit", boxSizing:"border-box", marginBottom:10 }}>
                <option value="">미배정</option>
                {project.members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </>)}
            {/* 일반 일정 색상 */}
            {addMode==="event" && (
              <div style={{ marginBottom:12 }}>
                <label style={{ display:"block", color:T.textSub, fontSize:11, fontWeight:700, marginBottom:6 }}>색상</label>
                <div style={{ display:"flex", gap:7 }}>
                  {["#6366f1","#10b981","#f59e0b","#ef4444","#ec4899","#3b82f6","#8b5cf6"].map(c=>(
                    <button key={c} onClick={()=>setAddColor(c)}
                      style={{ width:24,height:24,borderRadius:"50%",background:c,border:`3px solid ${addColor===c?"#fff":"transparent"}`,outline:addColor===c?`2px solid ${c}`:"none",cursor:"pointer" }} />
                  ))}
                </div>
              </div>
            )}
            {addErr && <p style={{ color:T.danger, fontSize:11, marginBottom:8 }}>⚠ {addErr}</p>}
            <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
              <button onClick={()=>setShowAdd(false)} style={{ padding:"8px 16px", background:"none", border:`1px solid ${T.border2}`, borderRadius:8, color:T.textSub, fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>취소</button>
              <button onClick={doAdd} disabled={addLoading}
                style={{ padding:"8px 20px", background:`linear-gradient(135deg,${T.accent},${T.accentSub})`, border:"none", borderRadius:8, color:"#fff", fontSize:12, fontWeight:700, cursor:addLoading?"default":"pointer", fontFamily:"inherit" }}>
                {addLoading?"추가 중...":(addMode==="task"?"✅ 작업 추가":"📌 일정 추가")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 작업 상세 */}
      {detailTask && (
        <div onClick={()=>setDetailTask(null)} style={{ position:"fixed", inset:0, zIndex:400, background:"rgba(0,0,0,.5)", display:"flex", alignItems:"center", justifyContent:"center" }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:16, padding:26, width:350, boxShadow:"0 16px 60px rgba(0,0,0,.3)" }}>
            <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:12 }}>
              <span style={{ fontSize:16 }}>{detailTask.procIcon}</span>
              <span style={{ fontSize:11, color:T.textMuted }}>{detailTask.procName}</span>
              <button onClick={()=>setDetailTask(null)} style={{ marginLeft:"auto", background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:17 }}>×</button>
            </div>
            <p style={{ color:T.text, fontSize:15, fontWeight:700, marginBottom:12 }}>{detailTask.title}</p>
            {[["시작일",detailTask.startDate?.slice(0,10)||"-"],["마감일",detailTask.deadline?.slice(0,10)||"-"],["상태",detailTask.status==="todo"?"미진행":detailTask.status==="doing"?"진행중":"완료"],["담당자",project.members.find(m=>m.id===detailTask.memberId)?.name||"미할당"]].map(([k,v])=>(
              <div key={k} style={{ display:"flex", gap:10, marginBottom:8, paddingBottom:8, borderBottom:`1px solid ${T.border}` }}>
                <span style={{ color:T.textMuted, fontSize:11, fontWeight:700, minWidth:44 }}>{k}</span>
                <span style={{ color:T.text, fontSize:12 }}>{v}</span>
              </div>
            ))}
            {isOwner && (
              <div style={{ display:"flex", gap:5, marginTop:8 }}>
                {["todo","doing","done"].map(s=>(
                  <button key={s} onClick={()=>{ onTaskChange(detailTask.procId,detailTask.id,{status:s}); setDetailTask(p=>({...p,status:s})); }}
                    style={{ flex:1, padding:"6px 0", background:detailTask.status===s?`${SC[s]}18`:T.surfaceHover, border:`1px solid ${detailTask.status===s?SC[s]:T.border2}`, borderRadius:7, color:detailTask.status===s?SC[s]:T.textMuted, fontSize:10, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
                    {s==="todo"?"미진행":s==="doing"?"진행중":"완료"}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 일반 일정 상세 */}
      {detailEvent && (
        <div onClick={()=>setDetailEvent(null)} style={{ position:"fixed", inset:0, zIndex:400, background:"rgba(0,0,0,.5)", display:"flex", alignItems:"center", justifyContent:"center" }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:16, padding:26, width:300, boxShadow:"0 16px 60px rgba(0,0,0,.3)" }}>
            <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:12 }}>
              <span style={{ width:10,height:10,borderRadius:"50%",background:detailEvent.color||T.accent,flexShrink:0 }} />
              <span style={{ fontSize:11, color:T.textMuted }}>일반 일정</span>
              <button onClick={()=>setDetailEvent(null)} style={{ marginLeft:"auto", background:"none", border:"none", color:T.textMuted, cursor:"pointer", fontSize:17 }}>×</button>
            </div>
            <p style={{ color:T.text, fontSize:15, fontWeight:700, marginBottom:12 }}>📌 {detailEvent.title}</p>
            <div style={{ display:"flex", gap:10, marginBottom:10, paddingBottom:10, borderBottom:`1px solid ${T.border}` }}>
              <span style={{ color:T.textMuted, fontSize:11, fontWeight:700, minWidth:44 }}>기간</span>
              <span style={{ color:T.text, fontSize:12 }}>{detailEvent.start} ~ {detailEvent.end}</span>
            </div>
            <button onClick={()=>{ saveGenEvents(genEvents.filter(g=>g.id!==detailEvent.id)); setDetailEvent(null); }}
              style={{ width:"100%", marginTop:8, padding:"8px 0", background:"transparent", border:`1px solid ${T.danger}`, borderRadius:8, color:T.danger, fontSize:12, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
              🗑 일정 삭제
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
function GanttEmbedded({ T, project, onTaskChange, onAddTask }) {
  const today = new Date();
  const todayStr = today.toISOString().slice(0,10);
  const [baseDate, setBaseDate] = useState(() => {
    const d = new Date(); d.setDate(1); return d.toISOString().slice(0,10);
  });
  const DAYS_SHOW = 42;
  const startDate = new Date(baseDate);
  const days = Array.from({length: DAYS_SHOW}, (_,i) => {
    const d = new Date(startDate); d.setDate(d.getDate()+i); return d.toISOString().slice(0,10);
  });
  const colW = 28;
  const rowH = 36;

  const allTasks = project.procedures.flatMap(proc =>
    proc.tasks.map(t => ({...t, procName: proc.name, procColor: proc.color||"#6366f1", procId: proc.id}))
  ).filter(t => t.deadline || t.startDate);

  const getX = (dateStr) => {
    const idx = days.indexOf(dateStr);
    return idx >= 0 ? idx * colW : null;
  };

  return (
    <div style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:14, overflow:"hidden", marginTop:8 }}>
      {/* 헤더 */}
      <div style={{ display:"flex", alignItems:"center", gap:10, padding:"12px 16px", borderBottom:`1px solid ${T.border}` }}>
        <button onClick={()=>{ const d=new Date(baseDate); d.setDate(d.getDate()-14); setBaseDate(d.toISOString().slice(0,10)); }}
          style={{ padding:"4px 10px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:6, color:T.textSub, fontSize:11, cursor:"pointer", fontFamily:"inherit" }}>← 이전</button>
        <button onClick={()=>{ const d=new Date(); d.setDate(1); setBaseDate(d.toISOString().slice(0,10)); }}
          style={{ padding:"4px 10px", background:`${T.accent}15`, border:`1px solid ${T.accent}44`, borderRadius:6, color:T.accent, fontSize:11, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>이번달</button>
        <button onClick={()=>{ const d=new Date(baseDate); d.setDate(d.getDate()+14); setBaseDate(d.toISOString().slice(0,10)); }}
          style={{ padding:"4px 10px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:6, color:T.textSub, fontSize:11, cursor:"pointer", fontFamily:"inherit" }}>다음 →</button>
        <span style={{ color:T.textMuted, fontSize:11, marginLeft:"auto" }}>{allTasks.length}개 작업 표시 중</span>
      </div>
      {/* 간트 그리드 */}
      <div style={{ overflowX:"auto" }}>
        <div style={{ minWidth: 180 + DAYS_SHOW * colW }}>
          {/* 날짜 헤더 */}
          <div style={{ display:"flex", borderBottom:`1px solid ${T.border}`, background:T.surfaceHover }}>
            <div style={{ width:180, flexShrink:0, padding:"6px 12px", fontSize:10, color:T.textMuted, fontWeight:700, borderRight:`1px solid ${T.border}` }}>작업명</div>
            {days.map(d=>{
              const isToday = d===todayStr;
              const dom = parseInt(d.slice(8));
              const dow = new Date(d).getDay();
              return (
                <div key={d} style={{ width:colW, flexShrink:0, textAlign:"center", padding:"4px 0", fontSize:9, fontWeight:isToday?700:400, color:isToday?T.accent:dow===0||dow===6?T.textMuted:T.textSub, background:isToday?`${T.accent}10`:"transparent", borderRight:`1px solid ${T.border}`, borderLeft:dom===1?`1px solid ${T.accent}44`:"none" }}>
                  {dom===1?d.slice(5,7)+"/1":dom}
                </div>
              );
            })}
          </div>
          {/* 작업 행 */}
          {allTasks.length===0 ? (
            <div style={{ padding:"24px 16px", color:T.textMuted, fontSize:12, textAlign:"center" }}>날짜가 설정된 작업이 없습니다. 작업에 시작일·마감일을 설정하세요.</div>
          ) : allTasks.map((t, ri) => {
            const s = t.startDate?.slice(0,10) || t.deadline?.slice(0,10);
            const e = t.deadline?.slice(0,10) || s;
            const x1 = getX(s), x2 = getX(e);
            const barW = x1!=null && x2!=null ? (x2-x1+colW) : x1!=null ? colW : 0;
            const barX = x1!=null ? x1 : x2!=null ? x2 : 0;
            const color = t.status==="done"?"#10b981":t.procColor;
            return (
              <div key={t.id} style={{ display:"flex", alignItems:"center", borderBottom:`1px solid ${T.border}`, height:rowH, position:"relative" }}>
                <div style={{ width:180, flexShrink:0, padding:"4px 12px", borderRight:`1px solid ${T.border}`, overflow:"hidden" }}>
                  <p style={{ color:T.text, fontSize:10, fontWeight:600, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", marginBottom:1, textDecoration:t.status==="done"?"line-through":"none" }}>{t.title}</p>
                  <p style={{ color:T.textMuted, fontSize:9, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{t.procName}</p>
                </div>
                {/* 날짜 셀 배경 */}
                <div style={{ display:"flex", position:"absolute", left:180, top:0, height:"100%" }}>
                  {days.map(d=>{
                    const dow=new Date(d).getDay();
                    return <div key={d} style={{ width:colW, flexShrink:0, height:"100%", background:d===todayStr?`${T.accent}08`:dow===0||dow===6?`${T.border}22`:"transparent", borderRight:`1px solid ${T.border}44` }} />;
                  })}
                </div>
                {/* 간트 바 */}
                {(x1!=null||x2!=null) && (
                  <div title={`${t.title}\n${s}~${e}`}
                    style={{ position:"absolute", left:180+barX, top:6, height:rowH-12, width:Math.max(barW,colW), background:`${color}cc`, borderRadius:6, cursor:"pointer", border:`1px solid ${color}`, display:"flex", alignItems:"center", paddingLeft:4, overflow:"hidden" }}
                    onClick={()=>onTaskChange(t.procId, t.id, {status: t.status==="done"?"todo":"done"})}>
                    <span style={{ fontSize:8, color:"#fff", fontWeight:700, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{t.status==="done"?"✓ ":""}{t.title}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function GanttTab({ T, project, onTaskChange, onAddTask, onUpdateProject, notify, isOwner = false, currentAccount }) {
  // 스케줄 수정 권한: 팀장 또는 DB에 저장된 ganttEditPerm이 true인 멤버
  const ganttEditPerm = project.ganttEditPerm || false;
  const canEdit = isOwner || ganttEditPerm;
  const today    = new Date();
  const todayStr = today.toISOString().slice(0, 10);

  // 담당자별 색상 맵 (캘린더 + 간트 공용)
  const PASTEL_COLORS = ["#a5b4fc","#93c5fd","#6ee7b7","#fcd34d","#f9a8d4","#fca5a5","#c4b5fd","#fdba74","#86efac","#67e8f9"];
  const memberColorMap = {};
  project.members.forEach((m, idx) => { memberColorMap[m.id] = PASTEL_COLORS[idx % PASTEL_COLORS.length]; });
  const getMemberColor = (task) => task.memberId && memberColorMap[task.memberId] ? memberColorMap[task.memberId] : "#94a3b8";

  const allTasks = project.procedures.flatMap(proc =>
    proc.tasks.map(t => ({
      ...t, procName: proc.name, procIcon: proc.icon, procId: proc.id,
      procColor: proc.color || T.accent,
      memberColor: getMemberColor(t), // 담당자 색상 (캘린더용)
    }))
  );

  // 날짜 범위 계산
  const taskDates = allTasks.flatMap(t => [t.startDate, t.deadline].filter(Boolean).map(d => new Date(d.slice(0,10))));
  const minDate = (() => {
    if (project.startDate) return new Date(project.startDate);
    if (taskDates.length) return new Date(Math.min(...taskDates) - 3 * 86400000);
    return new Date(today.getFullYear(), today.getMonth(), 1);
  })();
  const maxDate = (() => {
    if (project.endDate) return new Date(project.endDate);
    if (taskDates.length) return new Date(Math.max(...taskDates) + 7 * 86400000);
    return new Date(today.getFullYear(), today.getMonth() + 2, 0);
  })();

  const totalDiff = Math.max(Math.ceil((maxDate - minDate) / 86400000), 14);
  const [zoomStart, setZoomStart] = useState(0);
  const [zoomDays,  setZoomDays]  = useState(Math.min(totalDiff, 60));
  const [filterMember, setFilterMember] = useState("");
  const [editingTask, setEditingTask]   = useState(null);
  const [showTime, setShowTime]         = useState({});
  const [timeInputs, setTimeInputs]     = useState({});
  const [scheduleSubTab, setScheduleSubTab] = useState("calendar"); // "calendar" | "gantt"

  // 캘린더 상태
  const [calViewYear, setCalViewYear]   = useState(today.getFullYear());
  const [calViewMonth, setCalViewMonth] = useState(today.getMonth());
  const [calSelDay, setCalSelDay]       = useState(today.getDate());
  const [calDetailTask, setCalDetailTask] = useState(null);
  // 캘린더 우측 패널 리사이즈
  const [calSideW, setCalSideW]         = useState(160); // 기본: 최소(작업목록 좁게, 캘린더 넓게)
  const calResizingRef                  = useRef(false);
  const calResizeStartX                 = useRef(0);
  const calResizeStartW                 = useRef(160);
  const onCalResizerDown = (e) => {
    calResizingRef.current = true;
    calResizeStartX.current = e.clientX;
    calResizeStartW.current = calSideW;
    const onMove = (ev) => {
      if (!calResizingRef.current) return;
      // 왼쪽 드래그 → 작업목록 패널 넓어짐 (캘린더 넓어짐, 핸들이 오른쪽에 있으므로)
      const delta = calResizeStartX.current - ev.clientX;
      setCalSideW(Math.max(160, Math.min(480, calResizeStartW.current + delta)));
    };
    const onUp = () => { calResizingRef.current = false; window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };
  // 날짜 클릭 → 작업 추가 모달
  const [newTaskModal, setNewTaskModal] = useState(null);
  const [ntTitle, setNtTitle]           = useState("");
  const [ntMemberId, setNtMemberId]     = useState("");
  const [ntProcId, setNtProcId]         = useState("");
  const [ntStartDate, setNtStartDate]   = useState("");
  const [ntEndDate, setNtEndDate]       = useState("");
  const [ntSaving, setNtSaving]         = useState(false);

  const viewStart = new Date(minDate); viewStart.setDate(viewStart.getDate() + zoomStart);
  const days      = Array.from({ length: zoomDays }, (_, i) => { const d = new Date(viewStart); d.setDate(d.getDate() + i); return d; });
  const containerRef = useRef(null);
  const ganttScrollRef = useRef(null);
  const [containerW, setContainerW] = useState(700);

  // 캘린더 반응형 컨테이너 너비 감지
  const calContainerRef = useRef(null);
  const [calContainerW, setCalContainerW] = useState(900);
  useEffect(() => {
    if (!calContainerRef.current) return;
    const ro = new ResizeObserver(e => setCalContainerW(e[0].contentRect.width));
    ro.observe(calContainerRef.current);
    return () => ro.disconnect();
  }, []);
  const calIsNarrow = calContainerW < 680;

  // non-passive wheel handler (containerRef div)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handler = (e) => {
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      const delta = e.deltaY > 0 ? Math.floor(zoomDays * 0.15) : -Math.floor(zoomDays * 0.15);
      setZoomStart(s => Math.max(0, Math.min(totalDiff - zoomDays, s + delta)));
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomDays, totalDiff]);

  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(entries => { setContainerW(entries[0].contentRect.width - 200); });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  // 캘린더 날짜별 작업 맵 — 시작일~종료일 범위 전체 포함
  const calTasksByDate = {};
  const addToDate = (key, task, meta = {}) => {
    if (!calTasksByDate[key]) calTasksByDate[key] = [];
    calTasksByDate[key].push({ ...task, ...meta });
  };
  allTasks.forEach(t => {
    const start = t.startDate ? t.startDate.slice(0,10) : null;
    const end   = t.deadline  ? t.deadline.slice(0,10)  : null;
    if (start && end && start !== end) {
      // 범위 전체에 걸쳐 표시
      const s = new Date(start), e = new Date(end);
      let cur = new Date(s);
      while (cur <= e) {
        const k = cur.toISOString().slice(0,10);
        const isFirst = k === start;
        const isLast  = k === end;
        const isMid   = !isFirst && !isLast;
        const isMonthStart = !isFirst && cur.getDate() === 1; // 달이 바뀌는 첫날
        addToDate(k, t, { _range: true, _isStart: isFirst, _isEnd: isLast, _isMid: isMid, _isMonthStart: isMonthStart });
        cur.setDate(cur.getDate() + 1);
      }
    } else if (end) {
      addToDate(end, t, { _isEnd: true });
    } else if (start) {
      addToDate(start, t, { _isStart: true });
    }
  });
  const calFirstDay = new Date(calViewYear, calViewMonth, 1).getDay();
  const calDaysInMonth = new Date(calViewYear, calViewMonth + 1, 0).getDate();
  const calCells = [];
  for (let i = 0; i < calFirstDay; i++) calCells.push(null);
  for (let d = 1; d <= calDaysInMonth; d++) calCells.push(d);
  while (calCells.length % 7 !== 0) calCells.push(null);
  const calSelKey = `${calViewYear}-${String(calViewMonth+1).padStart(2,"0")}-${String(calSelDay).padStart(2,"0")}`;
  const calSelTasks = calTasksByDate[calSelKey] || [];

  const dayW = Math.max(Math.floor(containerW / zoomDays), 12);

  const zoomIn  = () => { const nd = Math.max(7, Math.floor(zoomDays * 0.6)); const c = zoomStart + Math.floor(zoomDays/2); setZoomDays(nd); setZoomStart(Math.max(0, c - Math.floor(nd/2))); };
  const zoomOut = () => { const nd = Math.min(totalDiff, Math.ceil(zoomDays * 1.5)); setZoomDays(nd); setZoomStart(Math.max(0, zoomStart - Math.floor((nd-zoomDays)/2))); };
  const panL    = () => setZoomStart(s => Math.max(0, s - Math.floor(zoomDays*0.3)));
  const panR    = () => setZoomStart(s => Math.min(totalDiff - zoomDays, s + Math.floor(zoomDays*0.3)));
  const reset   = () => { setZoomStart(0); setZoomDays(Math.min(totalDiff, 60)); };
  // 오늘로 이동
  const goToday = () => {
    const todayOff = Math.ceil((today - minDate) / 86400000);
    const newStart = Math.max(0, Math.min(totalDiff - zoomDays, todayOff - Math.floor(zoomDays / 2)));
    setZoomStart(newStart);
  };
  // 마우스 휠로 좌우 스크롤
  const handleWheel = null; // non-passive로 useEffect에서 처리

  const filteredTasks = allTasks.filter(t => !filterMember || t.memberId === filterMember);

  // 날짜가 실제로 설정된 경우만 반환 (기본값 자동 생성 안함)
  const getTaskStart    = t => t.startDate || null;
  const getTaskDeadline = t => t.deadline  || null;

  const getBar = t => {
    const startRaw = t.startDate || t.deadline;
    const endRaw   = t.deadline  || t.startDate;
    if (!startRaw && !endRaw) return null; // 날짜 없으면 바 없음
    const s = new Date((startRaw || endRaw).slice(0,10));
    const e = new Date((endRaw   || startRaw).slice(0,10));
    const sOff = Math.ceil((s - viewStart) / 86400000);
    const eOff = Math.ceil((e - viewStart) / 86400000);
    if (eOff < 0 || sOff > zoomDays) return null;
    const left  = Math.max(0, sOff) * dayW;
    const right = Math.min(zoomDays, Math.max(eOff, sOff + 1)) * dayW;
    const width = Math.max(right - left, dayW * 0.8);
    return { left, width, clipped: sOff < 0 || eOff > zoomDays };
  };

  const saveField = (task, field, value) => {
    const changes = { [field]: value };
    if (field === "startDate" && task.deadline && value > task.deadline) changes.deadline = value;
    if (field === "deadline"  && task.startDate && value < task.startDate) changes.startDate = value;
    // 시간이 표시 중이면 현재 입력된 시간도 함께 저장
    if (field === "startDate" && showTime[task.id])
      changes.startTime = timeInputs[task.id]?.startTime ?? task.startTime ?? "";
    if (field === "deadline" && showTime[task.id])
      changes.deadlineTime = timeInputs[task.id]?.deadlineTime ?? task.deadlineTime ?? "";
    onTaskChange(task.procId, task.id, changes);
    setEditingTask(null);
  };

  return (
    <div>
      {/* 헤더 */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 18 }}>
        <div>
          <h1 style={{ color:T.text, fontSize:24, fontWeight:800, marginBottom:4 }}>스케줄 관리</h1>
          <p style={{ color:T.textSub, fontSize:13 }}>캘린더로 일정을 관리하세요. 간트 차트는 작업 관리 탭에서 볼 수 있습니다.</p>
        </div>
        <div style={{ display:"flex", gap:8, alignItems:"center", flexShrink:0 }}>
          <span style={{ fontSize: 11, padding: "3px 10px", borderRadius: 100, background: canEdit ? `${T.success}15` : `${T.warn}15`, color: canEdit ? T.success : T.warn, fontWeight: 700 }}>
            {canEdit ? "✏️ 수정 가능" : "👁 읽기 전용"}
          </span>
          {isOwner && (
            <button onClick={() => onUpdateProject && onUpdateProject({ ganttEditPerm: !ganttEditPerm })}
              style={{ fontSize: 11, padding: "3px 10px", borderRadius: 100, background: ganttEditPerm ? `${T.accent}15` : T.surfaceHover, color: ganttEditPerm ? T.accent : T.textMuted, border: `1px solid ${ganttEditPerm ? T.accent : T.border2}`, cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>
              {ganttEditPerm ? "🔓 팀원 수정 허용 중" : "🔒 팀원 수정 잠금"}
            </button>
          )}
        </div>
      </div>

      {/* ── 캘린더 (캘린더 탭일 때만 표시) ── */}
      {true && (<div style={{ marginBottom: 24 }}>
      <div style={{ marginBottom: 12 }}>
        <div style={{ display:"flex", alignItems:"center", gap: 10, marginBottom: 12 }}>
          <button onClick={() => { if (calViewMonth===0){setCalViewYear(y=>y-1);setCalViewMonth(11);}else setCalViewMonth(m=>m-1); }} style={{ width:30,height:30,borderRadius:8,background:T.surfaceHover,border:`1px solid ${T.border2}`,color:T.textSub,fontSize:14,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center" }}>‹</button>
          <span style={{ color:T.text,fontSize:15,fontWeight:700,minWidth:110,textAlign:"center" }}>{calViewYear}년 {calViewMonth+1}월</span>
          <button onClick={() => { if (calViewMonth===11){setCalViewYear(y=>y+1);setCalViewMonth(0);}else setCalViewMonth(m=>m+1); }} style={{ width:30,height:30,borderRadius:8,background:T.surfaceHover,border:`1px solid ${T.border2}`,color:T.textSub,fontSize:14,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center" }}>›</button>
          <button onClick={() => { setCalViewYear(today.getFullYear());setCalViewMonth(today.getMonth());setCalSelDay(today.getDate()); }} style={{ padding:"4px 12px",background:`${T.accent}15`,border:`1px solid ${T.accent}44`,borderRadius:8,color:T.accent,fontSize:12,fontWeight:700,cursor:"pointer",fontFamily:"inherit" }}>오늘</button>
        </div>
        <div style={{ display:"flex", gap:0, position:"relative", height: calIsNarrow ? "auto" : "calc(100vh - 260px)", minHeight: calIsNarrow ? "auto" : 400, flexDirection: calIsNarrow ? "column" : "row" }} ref={calContainerRef}>
          {/* 캘린더 그리드 */}
          <div style={{ flex:1, minWidth:0, background:T.card, border:`1px solid ${T.border}`, borderRadius:14, overflow:"hidden", marginRight: calIsNarrow ? 0 : 12, marginBottom: calIsNarrow ? 12 : 0, display:"flex", flexDirection:"column", height: calIsNarrow ? "auto" : "100%", minHeight: calIsNarrow ? 340 : undefined }}>
            <div style={{ display:"grid",gridTemplateColumns:"repeat(7,1fr)",borderBottom:`1px solid ${T.border}`,flexShrink:0 }}>
              {["일","월","화","수","목","금","토"].map((d,i)=>(
                <div key={d} style={{ padding:"8px 0",textAlign:"center",fontSize:12,fontWeight:700,color:i===0?"#ef4444":i===6?"#3b82f6":T.textSub }}>{d}</div>
              ))}
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"repeat(7,1fr)",flex:1 }}>
              {calCells.map((d,i) => {
                if (!d) return <div key={`e${i}`} style={{ borderRight:`1px solid ${T.border}`,borderBottom:`1px solid ${T.border}`,background:T.surfaceHover+"33" }} />;
                const dk = `${calViewYear}-${String(calViewMonth+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
                const dt = calTasksByDate[dk]||[];
                const isToday = dk===todayStr;
                const isSel = calSelDay===d;
                const dow = (calFirstDay+d-1)%7;
                return (
                  <div key={d} onClick={()=>setCalSelDay(d)}
                    style={{ borderRight:`1px solid ${T.border}`,borderBottom:`1px solid ${T.border}`,padding:"5px",cursor:"pointer",background:isSel?`${T.accent}12`:isToday?`${T.accent}06`:"transparent",position:"relative" }}
                    onMouseEnter={e=>{if(!isSel)e.currentTarget.style.background=T.surfaceHover;}}
                    onMouseLeave={e=>{e.currentTarget.style.background=isSel?`${T.accent}12`:isToday?`${T.accent}06`:"transparent";}}>
                    <div style={{ marginBottom:3,display:"flex",alignItems:"center",justifyContent:"space-between" }}>
                      <span style={{ width:22,height:22,borderRadius:"50%",display:"inline-flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:isToday?800:500,background:isToday?T.accent:"transparent",color:isToday?"#fff":dow===0?"#ef4444":dow===6?"#3b82f6":T.text }}>{d}</span>
                      {canEdit && isSel && (
                        <button onClick={e=>{e.stopPropagation();setNewTaskModal({dateKey:dk});setNtTitle("");setNtMemberId("");setNtProcId(project.procedures[0]?.id||"");setNtStartDate(dk);setNtEndDate(dk);}}
                          style={{ width:16,height:16,borderRadius:"50%",background:T.accent,border:"none",color:"#fff",fontSize:11,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",lineHeight:1 }} title="작업 추가">+</button>
                      )}
                    </div>
                    {dt.slice(0,3).map((t,ti)=>{
                      const col = t.status==="done" ? T.success : (t.memberColor || t.procColor || T.accent);
                      const isRange = t._range;
                      const borderRadius = isRange
                        ? (t._isStart ? "4px 0 0 4px" : t._isEnd ? "0 4px 4px 0" : "0px")
                        : "4px";
                      const marginL = (isRange && !t._isStart) ? -5 : 0;
                      const marginR = (isRange && !t._isEnd)   ? -5 : 0;
                      const paddingL = (t._isStart || t._isMonthStart) ? 4 : 2;
                      // 제목 표시: 시작일 / 마감일 / 달이 바뀌는 첫날만
                      const showTitle = t._isStart || t._isEnd || t._isMonthStart || !isRange;
                      const label = t._isStart
                        ? `▶ ${t.title}`
                        : t._isEnd
                          ? `■ ${t.title}`
                          : t._isMonthStart
                            ? `· ${t.title}`
                            : t.title;
                      return (
                        <div key={`${t.id}${ti}`} onClick={e=>{e.stopPropagation();setCalDetailTask(t);}}
                          style={{ fontSize:9, padding:`0 2px 0 ${paddingL}px`,
                            height:16, lineHeight:"16px",
                            borderRadius, marginBottom:1, marginLeft:marginL, marginRight:marginR,
                            overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap",
                            background: t.status==="done" ? `${T.success}22` : `${col}22`,
                            color: col,
                            borderTop:`1px solid ${col}55`,
                            borderBottom:`1px solid ${col}55`,
                            borderLeft:  (t._isStart || t._isMonthStart) ? `2px solid ${col}` : "none",
                            borderRight: t._isEnd ? `1px solid ${col}55` : "none",
                            textDecoration: t.status==="done" ? "line-through" : "none",
                          }}>
                          {showTitle ? label : ""}
                        </div>
                      );
                    })}
                    {dt.length>3&&<div style={{fontSize:8,color:T.textMuted}}>+{dt.length-3}</div>}
                  </div>
                );
              })}
            </div>
          </div>
          {/* 리사이저 핸들 — 드래그로 작업목록 크기 조절 (넓은 뷰에서만 표시) */}
          {!calIsNarrow && <div onMouseDown={onCalResizerDown}
            style={{ width:8, cursor:"col-resize", flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center", margin:"0 4px" }}
            onMouseEnter={e => e.currentTarget.querySelector("div").style.background = T.accent}
            onMouseLeave={e => { if (!calResizingRef.current && e.currentTarget.querySelector("div")) e.currentTarget.querySelector("div").style.background = T.border2; }}>
            <div style={{ width:3, height:"60%", minHeight:40, borderRadius:2, background:T.border2, transition:"background .15s" }} />
          </div>}
          {/* 우측: 선택일 작업 */}
          <div style={{ width: calIsNarrow ? "100%" : calSideW, flexShrink:0, background:T.card, border:`1px solid ${T.border}`, borderRadius:14, padding:"14px", overflowY:"auto", height: calIsNarrow ? "auto" : "100%", maxHeight: calIsNarrow ? 240 : undefined, boxSizing:"border-box" }}>
            <p style={{ color:T.text,fontSize:13,fontWeight:700,marginBottom:10 }}>{calViewMonth+1}월 {calSelDay}일 · {calSelTasks.length}개</p>
            {calSelTasks.length===0?(
              <p style={{ color:T.textMuted,fontSize:12,textAlign:"center",marginTop:20 }}>일정 없음</p>
            ):calSelTasks.map((t,i)=>{
              const col = t.memberColor || t.procColor || T.accent;
              return (
              <div key={`${t.id}${i}`} onClick={()=>setCalDetailTask(t)}
                style={{ padding:"9px 11px",background:T.surface,border:`1px solid ${col}33`,borderRadius:9,marginBottom:7,cursor:"pointer",borderLeft:`3px solid ${col}` }}
                onMouseEnter={e=>e.currentTarget.style.background=T.surfaceHover}
                onMouseLeave={e=>e.currentTarget.style.background=T.surface}>
                <div style={{ display:"flex",alignItems:"center",gap:5,marginBottom:3 }}>
                  <span style={{ fontSize:11 }}>{t.procIcon}</span>
                  <span style={{ color:T.textMuted,fontSize:9 }}>{t.procName}</span>
                  <span style={{ marginLeft:"auto",fontSize:9,padding:"1px 5px",borderRadius:100,background:`${t._isStart?T.success:t.status==="done"?T.success:t.status==="doing"?T.warn:T.border}18`,color:t._isStart?T.success:t.status==="done"?T.success:t.status==="doing"?T.warn:T.textMuted,fontWeight:700 }}>
                    {t._isStart?"시작":t.status==="done"?"완료":t.status==="doing"?"진행중":"미진행"}
                  </span>
                </div>
                <p style={{ color:T.text,fontSize:11,fontWeight:600,textDecoration:t.status==="done"?"line-through":"none" }}>{t.title}</p>
                {(t.startTime||t.deadlineTime)&&<p style={{ color:T.textMuted,fontSize:9,marginTop:2 }}>{t._isStart&&t.startTime?`▶ ${t.startTime}`:""}{!t._isStart&&t.deadlineTime?`■ ${t.deadlineTime}`:""}</p>}
              </div>
            );})}
          </div>
        </div>
      </div>

      {/* 캘린더 작업 상세 모달 */}
      {calDetailTask && (
        <div onClick={()=>setCalDetailTask(null)} style={{ position:"fixed",inset:0,zIndex:400,background:"rgba(0,0,0,.5)",display:"flex",alignItems:"center",justifyContent:"center" }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:T.surface,border:`1px solid ${T.border}`,borderRadius:16,padding:26,width:400,boxShadow:"0 16px 60px rgba(0,0,0,.3)",maxHeight:"85vh",overflowY:"auto" }}>
            <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:14 }}>
              <span style={{ fontSize:16 }}>{calDetailTask.procIcon}</span>
              <span style={{ color:T.textMuted,fontSize:12 }}>{calDetailTask.procName}</span>
              {!canEdit && <span style={{ fontSize:10,padding:"2px 7px",borderRadius:100,background:`${T.warn}15`,color:T.warn,fontWeight:700,marginLeft:4 }}>읽기 전용</span>}
              <button onClick={()=>setCalDetailTask(null)} style={{ marginLeft:"auto",background:"none",border:"none",color:T.textMuted,cursor:"pointer",fontSize:18 }}>×</button>
            </div>
            <p style={{ color:T.text,fontSize:15,fontWeight:700,marginBottom:16 }}>{calDetailTask.title}</p>
            {/* 수정 가능 필드 */}
            <div style={{ display:"flex",flexDirection:"column",gap:10,marginBottom:14 }}>
              {/* 시작일+시간 */}
              <div style={{ display:"flex",gap:8,alignItems:"center" }}>
                <span style={{ color:T.textMuted,fontSize:11,fontWeight:700,minWidth:40 }}>시작일</span>
                <input type="date" disabled={!canEdit} value={calDetailTask.startDate?.slice(0,10)||""}
                  onChange={e=>{const v=e.target.value;onTaskChange(calDetailTask.procId,calDetailTask.id,{startDate:v});setCalDetailTask(p=>({...p,startDate:v}));}}
                  style={{ flex:1,padding:"4px 8px",background:canEdit?T.surfaceHover:T.surface,border:`1px solid ${T.border2}`,borderRadius:6,color:T.text,fontSize:12,outline:"none",fontFamily:"inherit",cursor:canEdit?"text":"not-allowed" }} />
                <input type="time" disabled={!canEdit} value={calDetailTask.startTime||""}
                  onChange={e=>{const v=e.target.value;onTaskChange(calDetailTask.procId,calDetailTask.id,{startTime:v});setCalDetailTask(p=>({...p,startTime:v}));}}
                  style={{ width:80,padding:"4px 6px",background:canEdit?T.surfaceHover:T.surface,border:`1px solid ${T.border2}`,borderRadius:6,color:T.text,fontSize:12,outline:"none",fontFamily:"inherit",cursor:canEdit?"text":"not-allowed" }} />
              </div>
              {/* 마감일+시간 */}
              <div style={{ display:"flex",gap:8,alignItems:"center" }}>
                <span style={{ color:T.textMuted,fontSize:11,fontWeight:700,minWidth:40 }}>마감일</span>
                <input type="date" disabled={!canEdit} value={calDetailTask.deadline?.slice(0,10)||""}
                  onChange={e=>{const v=e.target.value;onTaskChange(calDetailTask.procId,calDetailTask.id,{deadline:v});setCalDetailTask(p=>({...p,deadline:v}));}}
                  style={{ flex:1,padding:"4px 8px",background:canEdit?T.surfaceHover:T.surface,border:`1px solid ${T.border2}`,borderRadius:6,color:T.text,fontSize:12,outline:"none",fontFamily:"inherit",cursor:canEdit?"text":"not-allowed" }} />
                <input type="time" disabled={!canEdit} value={calDetailTask.deadlineTime||""}
                  onChange={e=>{const v=e.target.value;onTaskChange(calDetailTask.procId,calDetailTask.id,{deadlineTime:v});setCalDetailTask(p=>({...p,deadlineTime:v}));}}
                  style={{ width:80,padding:"4px 6px",background:canEdit?T.surfaceHover:T.surface,border:`1px solid ${T.border2}`,borderRadius:6,color:T.text,fontSize:12,outline:"none",fontFamily:"inherit",cursor:canEdit?"text":"not-allowed" }} />
              </div>
              {/* 담당자 */}
              <div style={{ display:"flex",gap:8,alignItems:"center" }}>
                <span style={{ color:T.textMuted,fontSize:11,fontWeight:700,minWidth:40 }}>담당자</span>
                <span style={{ color:T.text,fontSize:12 }}>{project.members.find(m=>m.id===calDetailTask.memberId)?.name||"미할당"}</span>
              </div>
            </div>
            {/* 상태 버튼 */}
            {canEdit ? (
              <div style={{ display:"flex",gap:6 }}>
                {["todo","doing","done"].map(s=>(
                  <button key={s} onClick={()=>{onTaskChange(calDetailTask.procId,calDetailTask.id,{status:s});setCalDetailTask(prev=>({...prev,status:s}));}}
                    style={{ flex:1,padding:"7px 0",background:calDetailTask.status===s?`${T.accent}18`:T.surfaceHover,border:`1px solid ${calDetailTask.status===s?T.accent:T.border2}`,borderRadius:7,color:calDetailTask.status===s?T.accent:T.textMuted,fontSize:11,fontWeight:700,cursor:"pointer",fontFamily:"inherit",transition:"all .15s" }}>
                    {s==="todo"?"미진행":s==="doing"?"진행중":"완료"}
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ padding:"8px 12px",background:`${T.warn}10`,borderRadius:8,border:`1px solid ${T.warn}33` }}>
                <p style={{ color:T.warn,fontSize:11,fontWeight:600 }}>👁 읽기 전용 — 팀장에게 수정 권한을 요청하세요</p>
              </div>
            )}
          </div>
        </div>
      )}
      </div>)}

      {/* 날짜 클릭 → 작업 추가 모달 */}
      {newTaskModal && (
        <div onClick={()=>setNewTaskModal(null)} style={{ position:"fixed",inset:0,zIndex:500,background:"rgba(0,0,0,.5)",display:"flex",alignItems:"center",justifyContent:"center" }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:T.surface,border:`1px solid ${T.border}`,borderRadius:16,padding:28,width:420,boxShadow:"0 16px 60px rgba(0,0,0,.35)" }}>
            <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:20 }}>
              <h3 style={{ color:T.text,fontSize:15,fontWeight:800 }}>📝 새 작업 추가</h3>
              <button onClick={()=>setNewTaskModal(null)} style={{ background:"none",border:"none",color:T.textMuted,fontSize:18,cursor:"pointer" }}>×</button>
            </div>
            <div style={{ display:"flex",flexDirection:"column",gap:12 }}>
              {/* 작업 이름 */}
              <div>
                <label style={{ display:"block",color:T.textSub,fontSize:11,fontWeight:700,marginBottom:5 }}>작업 이름 *</label>
                <input value={ntTitle} onChange={e=>setNtTitle(e.target.value)} placeholder="작업 이름 입력"
                  style={{ width:"100%",padding:"8px 12px",background:T.surfaceHover,border:`1px solid ${T.border2}`,borderRadius:8,color:T.text,fontSize:13,outline:"none",fontFamily:"inherit",boxSizing:"border-box" }} />
              </div>
              {/* 절차 선택 */}
              <div>
                <label style={{ display:"block",color:T.textSub,fontSize:11,fontWeight:700,marginBottom:5 }}>절차 *</label>
                <select value={ntProcId} onChange={e=>setNtProcId(e.target.value)}
                  style={{ width:"100%",padding:"8px 12px",background:T.surfaceHover,border:`1px solid ${T.border2}`,borderRadius:8,color:T.text,fontSize:13,outline:"none",fontFamily:"inherit",boxSizing:"border-box" }}>
                  <option value="">절차 선택...</option>
                  {project.procedures.map(p=><option key={p.id} value={p.id}>{p.icon} {p.name}</option>)}
                </select>
              </div>
              {/* 담당자 선택 */}
              <div>
                <label style={{ display:"block",color:T.textSub,fontSize:11,fontWeight:700,marginBottom:5 }}>담당자</label>
                <select value={ntMemberId} onChange={e=>setNtMemberId(e.target.value)}
                  style={{ width:"100%",padding:"8px 12px",background:T.surfaceHover,border:`1px solid ${T.border2}`,borderRadius:8,color:T.text,fontSize:13,outline:"none",fontFamily:"inherit",boxSizing:"border-box" }}>
                  <option value="">담당자 없음</option>
                  {project.members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
              {/* 시작일 / 마감일 */}
              <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
                <div>
                  <label style={{ display:"block",color:T.textSub,fontSize:11,fontWeight:700,marginBottom:5 }}>시작일</label>
                  <input type="date" value={ntStartDate} onChange={e=>setNtStartDate(e.target.value)}
                    style={{ width:"100%",padding:"8px 10px",background:T.surfaceHover,border:`1px solid ${T.border2}`,borderRadius:8,color:T.text,fontSize:12,outline:"none",fontFamily:"inherit",boxSizing:"border-box" }} />
                </div>
                <div>
                  <label style={{ display:"block",color:T.textSub,fontSize:11,fontWeight:700,marginBottom:5 }}>마감일</label>
                  <input type="date" value={ntEndDate} onChange={e=>setNtEndDate(e.target.value)}
                    style={{ width:"100%",padding:"8px 10px",background:T.surfaceHover,border:`1px solid ${T.border2}`,borderRadius:8,color:T.text,fontSize:12,outline:"none",fontFamily:"inherit",boxSizing:"border-box" }} />
                </div>
              </div>
            </div>
            <div style={{ display:"flex",gap:10,marginTop:20 }}>
              <button onClick={()=>setNewTaskModal(null)}
                style={{ flex:1,padding:"9px 0",background:T.surfaceHover,border:`1px solid ${T.border2}`,borderRadius:9,color:T.textSub,fontSize:13,cursor:"pointer",fontFamily:"inherit" }}>취소</button>
              <button disabled={!ntTitle.trim()||!ntProcId||ntSaving} onClick={async()=>{
                if(!ntTitle.trim()||!ntProcId) return;
                setNtSaving(true);
                try {
                  await onAddTask(ntProcId, ntTitle.trim(), ntMemberId||null, ntStartDate||null, ntEndDate||null);
                  setNewTaskModal(null);
                } catch(e){ notify("작업 추가 실패: "+e.message,"err"); }
                finally { setNtSaving(false); }
              }} style={{ flex:2,padding:"9px 0",background:!ntTitle.trim()||!ntProcId?T.border2:`linear-gradient(135deg,${T.accent},${T.accentSub})`,border:"none",borderRadius:9,color:!ntTitle.trim()||!ntProcId?T.textMuted:"#fff",fontSize:13,fontWeight:700,cursor:!ntTitle.trim()||!ntProcId?"default":"pointer",fontFamily:"inherit" }}>
                {ntSaving?"추가 중...":"✅ 작업 추가"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 간트 차트 (간트 탭일 때만 표시) ── */}
      {/* 간트 차트는 작업 관리 탭으로 이동 */}
    </div>
  );
}

// ─── MY TASKS TAB (개인 간트차트 포함) ───────────────────────────
function MyTasksTab({ T, project, loginName, onTaskChange, onDeleteTask, onFileUpload, notify, isOwner = false, currentAccount }) {
  const me = project.members.find(m => m.name === loginName);
  // 수정 권한: 팀장이거나 ganttEditPerm(전체 수정 허용)이 켜져 있으면 수정 가능
  const canEdit = isOwner || (project.ganttEditPerm || false);
  const allMine = project.procedures.flatMap(proc =>
    proc.tasks.filter(t => t.memberId === me?.id || t.memberName === loginName)
      .map(t => ({ ...t, procName: proc.name, procIcon: proc.icon, procId: proc.id }))
  );
  const [selectedTask, setSelectedTask] = useState(null);
  const [myTab, setMyTab] = useState("kanban");
  const [aiRec, setAiRec] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const groups = { todo: allMine.filter(t => t.status === "todo"), doing: allMine.filter(t => t.status === "doing"), done: allMine.filter(t => t.status === "done") };

  const getAiRecommendation = async () => {
    setAiLoading(true); setAiRec(null);
    const todayStr = new Date().toISOString().slice(0, 10);
    const taskSummary = allMine.filter(t => t.status !== "done").map(t =>
      `- ${t.title} [${t.status}] 마감:${t.deadline || "미정"} 절차:${t.procName}`
    ).join("\n");
    try {
      const { text } = await callClaude({
        prompt: `오늘 날짜는 ${todayStr}입니다. 다음은 ${loginName}님의 미완료 작업 목록입니다:\n${taskSummary}\n\n이 작업들을 분석하여 오늘 우선 처리해야 할 작업 TOP 3와 이유를 간결하게 알려주세요. 반드시 아래 JSON 형식만 출력하세요:\n{"recommendations":[{"task":"작업명","reason":"이유","priority":"high|medium|low"}]}`,
        maxTokens: 800,
      });
      const parsed = JSON.parse(text.replace(/```json|```/g, "").trim());
      setAiRec(parsed.recommendations || []);
    } catch { setAiRec([{ task: "AI 추천 불가", reason: "잠시 후 다시 시도해주세요.", priority: "low" }]); }
    finally { setAiLoading(false); }
  };

  const priorityColors = { high: "#ef4444", medium: "#f59e0b", low: "#10b981" };
  const priorityLabels = { high: "🔴 높음", medium: "🟡 보통", low: "🟢 낮음" };

  return (
    <div>
      {selectedTask && (
        <TaskDetailModal T={T} task={selectedTask} members={project.members} loginName={loginName}
          readOnly={!canEdit}
          onClose={() => setSelectedTask(null)}
          onChange={ch => { onTaskChange(selectedTask.procId, selectedTask.id, ch); setSelectedTask(prev => ({ ...prev, ...ch })); }}
          onFileUpload={files => onFileUpload(selectedTask.procId, selectedTask, files).then(newFiles => setSelectedTask(prev => ({ ...prev, files: newFiles })))} />
      )}

      <div style={{ display:"flex", alignItems:"center", justifyContent: "space-between", marginBottom: 20 }}>
        <div>
          <h1 style={{ color:T.text, fontSize:24, fontWeight:800, marginBottom:4 }}>내 작업</h1>
          <p style={{ color:T.textSub, fontSize:13 }}>{loginName}님에게 할당된 작업을 관리하세요</p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {/* 뷰 전환 탭 */}
          <div style={{ display: "flex", background: T.surfaceHover, borderRadius: 9, padding: 3, border: `1px solid ${T.border}` }}>
            {[["kanban","📋 칸반"],["gantt","📅 일정"]].map(([v, label]) => (
              <button key={v} onClick={() => setMyTab(v)}
                style={{ padding: "6px 14px", border: "none", borderRadius: 7, cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: 700, background: myTab === v ? T.surface : "transparent", color: myTab === v ? T.text : T.textMuted, boxShadow: myTab === v ? "0 1px 4px rgba(0,0,0,.1)" : "none", transition: "all .15s" }}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 요약 통계 */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10, marginBottom: 20 }}>
        {[["미진행", groups.todo.length, SC.todo], ["진행중", groups.doing.length, SC.doing], ["완료", groups.done.length, SC.done]].map(([label, cnt, color]) => (
          <div key={label} style={{ padding: "12px 16px", background: T.surface, border: `1px solid ${T.border}`, borderRadius: 11, textAlign: "center" }}>
            <div style={{ color, fontSize: 20, fontWeight: 800 }}>{cnt}</div>
            <div style={{ color: T.textSub, fontSize: 11, marginTop: 2 }}>{label}</div>
          </div>
        ))}
      </div>

      {allMine.length === 0 ? (
        <div style={{ textAlign: "center", padding: "60px 40px", background: T.card, borderRadius: 15, border: `1px solid ${T.border}` }}>
          <div style={{ fontSize: 36, marginBottom: 10 }}>🎉</div>
          <p style={{ color: T.textSub, fontSize: 14, marginBottom: 5 }}>할당된 작업이 없습니다.</p>
          <p style={{ ...SS.t12, color:T.textMuted }}>작업 관리 탭에서 "{loginName}"으로 담당자를 지정하세요.</p>
        </div>
      ) : myTab === "kanban" ? (
        /* ── 칸반 뷰 ── */
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
          {Object.entries(groups).map(([status, tasks]) => (
            <div key={status}>
              <div style={{ display:"flex", alignItems:"center", gap: 6, marginBottom: 10, padding: "8px 12px", background: `${SC[status]}12`, borderRadius: 8, border: `1px solid ${SC[status]}33` }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: SC[status] }} />
                <span style={{ color: SC[status], fontSize: 12, fontWeight: 700 }}>{ST[status]}</span>
                <span style={{ color: T.textMuted, fontSize: 11, marginLeft: "auto" }}>({tasks.length})</span>
              </div>
              <div style={{ display:"flex", flexDirection:"column", gap: 8 }}>
                {tasks.map(t => {
                  const isOverdue = t.deadline && t.status !== "done" && new Date(t.deadline.slice(0,10)) < new Date();
                  const fCount = (t.files || []).length;
                  const cCount = (t.comments || []).length;
                  return (
                    <div key={t.id} onClick={() => setSelectedTask(t)}
                      style={{ padding: "12px 13px", background: T.card, border: `1px solid ${T.border}`, borderRadius: 11, cursor: "pointer", transition: "all .15s" }}
                      onMouseEnter={e => { e.currentTarget.style.borderColor = T.accent; e.currentTarget.style.boxShadow = `0 2px 12px ${T.accent}22`; }}
                      onMouseLeave={e => { e.currentTarget.style.borderColor = T.border; e.currentTarget.style.boxShadow = "none"; }}>
                      <div style={{ display:"flex", alignItems:"center", gap: 5, marginBottom: 5 }}>
                        <span style={{ fontSize: 11 }}>{t.procIcon}</span>
                        <span style={{ ...SS.t10, color:T.textMuted }}>{t.procName}</span>
                      </div>
                      <p style={{ color: t.status === "done" ? T.textMuted : T.text, fontSize: 12, fontWeight: 600, lineHeight: 1.4, textDecoration: t.status === "done" ? "line-through" : "none", marginBottom: 7 }}>{t.title}</p>
                      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 7 }}>
                        {t.startDate && <span style={{ fontSize: 9, padding: "2px 5px", borderRadius: 100, background: `${T.success}10`, color: T.success, fontWeight: 600 }}>▶ {t.startDate.slice(0,10)}{t.startTime ? ` ${t.startTime}` : ""}</span>}
                        {t.deadline && <span style={{ fontSize: 9, padding: "2px 5px", borderRadius: 100, background: isOverdue ? `${T.danger}15` : `${T.warn}10`, color: isOverdue ? T.danger : T.warn, fontWeight: 700 }}>■ {t.deadline.slice(0,10)}{t.deadlineTime ? ` ${t.deadlineTime}` : ""} {isOverdue ? "⚠" : ""}</span>}
                        {fCount > 0 && <span style={{ fontSize: 9, padding: "2px 5px", borderRadius: 100, background: `${T.accent}10`, color: T.accent, fontWeight: 600 }}>📎 {fCount}</span>}
                        {cCount > 0 && <span style={{ fontSize: 9, padding: "2px 5px", borderRadius: 100, background: `${T.success}10`, color: T.success, fontWeight: 600 }}>💬 {cCount}</span>}
                      </div>
                      <div style={{ display: "flex", gap: 4 }} onClick={e => e.stopPropagation()}>
                        {["todo","doing","done"].map(s => (
                          <button key={s} onClick={() => onTaskChange(t.procId, t.id, { status: s })}
                            style={{ flex: 1, padding: "3px 0", background: t.status === s ? `${SC[s]}18` : T.surfaceHover, border: `1px solid ${t.status === s ? SC[s] : T.border2}`, borderRadius: 5, color: t.status === s ? SC[s] : T.textMuted, fontSize: 9, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                            {ST[s]}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* ── 개인 간트차트 뷰 ── */
        <MyGanttView T={T} tasks={allMine} members={project.members} procedures={project.procedures} />
      )}
    </div>
  );
}

// ─── 개인 간트차트 (내 작업 탭용) ───────────────────────────────────
function MyGanttView({ T, tasks, members = [], procedures = [] }) {
  const today    = new Date();
  const todayStr = today.toISOString().slice(0,10);

  const allDates = tasks.flatMap(t => [t.startDate, t.deadline].filter(Boolean).map(d => new Date(d)));
  const minDate = allDates.length ? new Date(Math.min(...allDates) - 3*86400000) : new Date(today.getFullYear(), today.getMonth(), 1);
  const maxDate = allDates.length ? new Date(Math.max(...allDates) + 7*86400000) : new Date(today.getFullYear(), today.getMonth()+2, 0);
  const totalDiff = Math.max(Math.ceil((maxDate - minDate)/86400000), 14);

  const [zoomStart, setZoomStart] = useState(0);
  const [zoomDays,  setZoomDays]  = useState(Math.min(totalDiff, 30));
  const containerRef = useRef(null);
  const [containerW, setContainerW] = useState(600);

  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(e => setContainerW(e[0].contentRect.width - 240));
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  const viewStart = new Date(minDate); viewStart.setDate(viewStart.getDate() + zoomStart);
  const days = Array.from({ length: zoomDays }, (_, i) => { const d = new Date(viewStart); d.setDate(d.getDate()+i); return d; });
  const dayW = Math.max(Math.floor(containerW / zoomDays), 12);

  const PASTEL_COLORS = ["#a5b4fc","#93c5fd","#6ee7b7","#fcd34d","#f9a8d4","#fca5a5","#c4b5fd","#fdba74","#86efac","#67e8f9"];
  const memberColorMap = {};
  members.forEach((m, idx) => { memberColorMap[m.id] = PASTEL_COLORS[idx % PASTEL_COLORS.length]; });
  const procColorMap = {};
  procedures.forEach((p, idx) => { procColorMap[p.id] = p.color || PASTEL_COLORS[idx % PASTEL_COLORS.length]; });
  const getTaskColor = t => t.memberId && memberColorMap[t.memberId] ? memberColorMap[t.memberId] : (t.procId && procColorMap[t.procId] ? procColorMap[t.procId] : PASTEL_COLORS[0]);
  const legendMembers = members.filter(m => tasks.some(t => t.memberId === m.id));

  const goToday = () => {
    const off = Math.ceil((today - minDate) / 86400000);
    setZoomStart(Math.max(0, Math.min(totalDiff - zoomDays, off - Math.floor(zoomDays / 2))));
  };

  useEffect(() => {
    const el = containerRef.current; if (!el) return;
    const handler = e => {
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      const delta = e.deltaY > 0 ? Math.floor(zoomDays*0.15) : -Math.floor(zoomDays*0.15);
      setZoomStart(s => Math.max(0, Math.min(totalDiff-zoomDays, s+delta)));
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomDays, totalDiff]);

  const getBar = t => {
    const startRaw = t.startDate || t.deadline;
    if (!startRaw) return null;
    const s = new Date(startRaw);
    const e = new Date(t.deadline || startRaw);
    const sOff = Math.ceil((s - viewStart)/86400000);
    const eOff = Math.ceil((e - viewStart)/86400000);
    if (eOff < 0 || sOff > zoomDays) return null;
    const left = Math.max(0, sOff)*dayW;
    const right = Math.min(zoomDays, Math.max(eOff, sOff+1))*dayW;
    return { left, width: Math.max(right-left, dayW*0.8) };
  };

  return (
    <div>
      <div style={{ display:"flex", gap:7, marginBottom:12, alignItems:"center", flexWrap:"wrap" }}>
        <span style={{ color:T.textMuted, fontSize:11 }}>줌:</span>
        {[["−", () => setZoomDays(d => Math.min(totalDiff, Math.ceil(d*1.5)))],
          ["+", () => setZoomDays(d => Math.max(7, Math.floor(d*0.6)))],
          ["전체", () => { setZoomStart(0); setZoomDays(Math.min(totalDiff,30)); }],
          ["◀", () => setZoomStart(s => Math.max(0, s - Math.floor(zoomDays*0.3)))],
          ["▶", () => setZoomStart(s => Math.min(totalDiff-zoomDays, s + Math.floor(zoomDays*0.3)))]
        ].map(([l, fn]) => (
          <button key={l} onClick={fn} style={{ padding:"4px 9px", background:T.surfaceHover, border:`1px solid ${T.border2}`, borderRadius:6, color:T.textSub, fontSize:11, cursor:"pointer", fontFamily:"inherit" }}>{l}</button>
        ))}
        <button onClick={goToday} style={{ padding:"4px 10px", background:`${T.accent}15`, border:`1px solid ${T.accent}44`, borderRadius:6, color:T.accent, fontSize:11, fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>📍 오늘</button>
        <span style={{ fontSize:10, padding:"2px 8px", borderRadius:100, background:`${T.warn}15`, color:T.warn, fontWeight:600, marginLeft:"auto" }}>👁 보기 전용 · 수정은 스케줄 탭에서</span>
      </div>

      <div ref={containerRef} style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, overflow:"auto", minHeight:200 }}>
        <div style={{ display:"flex", borderBottom:`1px solid ${T.border}`, position:"sticky", top:0, background:T.card, zIndex:2 }}>
          <div style={{ width:240, flexShrink:0, padding:"8px 16px", borderRight:`1px solid ${T.border}`, color:T.textMuted, fontSize:11, fontWeight:600 }}>내 작업</div>
          <div style={{ display:"flex", minWidth:days.length*dayW }}>
            {days.map((d,i) => (
              <div key={i} style={{ width:dayW, flexShrink:0, textAlign:"center", borderRight:d.getDay()===0?`1px solid ${T.border}`:"none", background:d.toDateString()===today.toDateString()?`${T.accent}20`:(d.getDay()===0||d.getDay()===6)?`${T.border}33`:"transparent", padding:"3px 0" }}>
                {(i===0||d.getDate()===1) && <div style={{ color:T.textMuted, fontSize:9, fontWeight:700 }}>{d.getMonth()+1}월</div>}
                {dayW>=14 && <div style={{ color:d.toDateString()===today.toDateString()?T.accent:T.textMuted, fontSize:9, fontWeight:d.toDateString()===today.toDateString()?800:400 }}>{d.getDate()}</div>}
              </div>
            ))}
          </div>
        </div>

        {tasks.length === 0 ? (
          <div style={{ padding:"40px 0", textAlign:"center", color:T.textMuted, fontSize:12 }}>내 작업이 없습니다</div>
        ) : tasks.map(t => {
          const bar = getBar(t);
          const color = getTaskColor(t);
          const isOverdue = t.deadline && t.deadline < todayStr && t.status !== "done";
          const memberName = members.find(m => m.id === t.memberId)?.name || "";
          return (
            <div key={t.id} style={{ display:"flex", borderBottom:`1px solid ${T.border}`, minHeight:60 }}>
              <div style={{ width:240, flexShrink:0, padding:"8px 14px", borderRight:`1px solid ${T.border}`, display:"flex", flexDirection:"column", justifyContent:"center", gap:3 }}>
                <div style={{ display:"flex", alignItems:"center", gap:5 }}>
                  {t.memberId && memberColorMap[t.memberId] && <div style={{ width:7, height:7, borderRadius:"50%", background:memberColorMap[t.memberId], flexShrink:0 }} />}
                  <p style={{ color:T.text, fontSize:11, fontWeight:600, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", flex:1 }}>{t.title}</p>
                </div>
                {memberName && <span style={{ color:T.textSub, fontSize:9 }}>👤 {memberName}</span>}
                <div style={{ display:"flex", gap:3, flexWrap:"wrap" }}>
                  {t.startDate
                    ? <span style={{ fontSize:9, padding:"1px 5px", borderRadius:3, background:`${T.success}12`, color:T.success, border:`1px solid ${T.success}22` }}>▶ {t.startDate.slice(0,10)}</span>
                    : <span style={{ fontSize:9, padding:"1px 5px", borderRadius:3, background:T.surfaceHover, color:T.textMuted, border:`1px solid ${T.border2}`, opacity:.6, fontStyle:"italic" }}>▶ 시작일 미설정</span>}
                  {t.deadline
                    ? <span style={{ fontSize:9, padding:"1px 5px", borderRadius:3, background:isOverdue?`${T.danger}12`:`${T.warn}10`, color:isOverdue?T.danger:T.warn, border:`1px solid ${isOverdue?T.danger:T.warn}22` }}>■ {t.deadline.slice(0,10)}{isOverdue?" ⚠":""}</span>
                    : <span style={{ fontSize:9, padding:"1px 5px", borderRadius:3, background:T.surfaceHover, color:T.textMuted, border:`1px solid ${T.border2}`, opacity:.6, fontStyle:"italic" }}>■ 마감일 미설정</span>}
                </div>
              </div>
              <div style={{ position:"relative", flex:1, display:"flex", alignItems:"center", minWidth:days.length*dayW, overflow:"hidden" }}>
                {(() => { const off=Math.ceil((today-viewStart)/86400000); return off>=0&&off<=zoomDays?<div style={{ position:"absolute", left:off*dayW, top:0, bottom:0, width:1.5, background:T.accent, opacity:.6, zIndex:2 }}/>:null; })()}
                {days.map((d2,i) => (d2.getDay()===0||d2.getDay()===6)?<div key={i} style={{ position:"absolute", left:i*dayW, top:0, bottom:0, width:dayW, background:`${T.border}33` }}/>:null)}
                {bar && (
                  <div style={{ position:"absolute", left:bar.left+1, width:bar.width-2, height:28, borderRadius:6, background:t.status==="done"?`${T.success}88`:isOverdue?`${T.danger}88`:`${color}cc`, border:`1px solid ${color}`, display:"flex", alignItems:"center", paddingLeft:8, overflow:"hidden", boxShadow:`0 2px 8px ${color}44` }}>
                    <span style={{ color:"#fff", fontSize:10, fontWeight:700, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis", textShadow:"0 1px 2px rgba(0,0,0,.35)" }}>{t.title}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {legendMembers.length > 0 && (
        <div style={{ marginTop:8, display:"flex", gap:10, flexWrap:"wrap", alignItems:"center" }}>
          <span style={{ color:T.textMuted, fontSize:10, fontWeight:600 }}>담당자:</span>
          {legendMembers.map(m => (
            <div key={m.id} style={{ display:"flex", alignItems:"center", gap:3, color:T.textMuted, fontSize:10 }}>
              <div style={{ width:7, height:7, borderRadius:2, background:memberColorMap[m.id]+"bb", border:`1px solid ${memberColorMap[m.id]}` }} /> {m.name}
            </div>
          ))}
          <div style={{ width:1, height:10, background:T.border2 }} />
          <div style={{ display:"flex", alignItems:"center", gap:3, color:T.textMuted, fontSize:10 }}><div style={{ width:7, height:7, borderRadius:2, background:T.success+"88" }} /> 완료</div>
          <div style={{ display:"flex", alignItems:"center", gap:3, color:T.textMuted, fontSize:10 }}><div style={{ width:7, height:7, borderRadius:2, background:T.danger+"88" }} /> 기한초과</div>
        </div>
      )}
    </div>
  );
}
