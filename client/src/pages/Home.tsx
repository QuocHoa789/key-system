import { useCaptcha } from "@/components/Turnstile";
import * as Editor from "@radix-ui/react-dialog";

import { useEffect, useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Code2,
  ChevronDown,
  Clock3,
  Copy,
  Crown,
  Database,
  ExternalLink,
  FileUp,
  Fingerprint,
  KeyRound,
  LayoutDashboard, List, LayoutGrid, Layers3,
  LogIn,
  LogOut,
  Menu,
  MoreHorizontal,
  Plus,
  Pencil,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
  Trash2,
  UserRound,
  Users,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

type StatusFilter = "all" | "unactivated" | "active" | "exhausted" | "expired" | "revoked";
type DashboardTab = "overview" | "keys" | "activity" | "files";

const statusMeta: Record<Exclude<StatusFilter, "all">, { label: string; tone: string; dot: string }> = {
  unactivated: { label: "Chưa dùng", tone: "status-neutral", dot: "dot-neutral" },
  active: { label: "Đang dùng", tone: "status-active", dot: "dot-active" },
  exhausted: { label: "Hết lượt", tone: "status-warning", dot: "dot-warning" },
  expired: { label: "Hết hạn", tone: "status-danger", dot: "dot-danger" },
  revoked: { label: "Đã khóa", tone: "status-danger", dot: "dot-danger" },
};

function formatDate(value: Date | string | null | undefined, withTime = false) {
  if (!value) return "Không giới hạn";
  return new Intl.DateTimeFormat("vi-VN", withTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }).format(new Date(value));
}

function getFingerprint() {
  const storageKey = "keyforge_fingerprint";
  try {
    const existing = localStorage.getItem(storageKey);
    if (existing) return existing;
    const generated = `browser-${crypto.randomUUID()}`;
    localStorage.setItem(storageKey, generated);
    return generated;
  } catch {
    return `browser-${crypto.randomUUID()}`;
  }
}

function StatusBadge({ status }: { status: string }) {
  const meta = statusMeta[status as Exclude<StatusFilter, "all">] ?? statusMeta.unactivated;
  return (
    <span className={`status-badge ${meta.tone}`}>
      <span className={`status-dot ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand ${compact ? "brand-compact" : ""}`}>
      <span className="brand-mark"><Layers3 size={28} strokeWidth={2.4}/></span>
      {!compact && <span className="brand-wordmark">Key<span>Forge</span></span>}
    </div>
  );
}

function PublicActivation() {
  const [keyValue, setKeyValue] = useState("");
  const [result, setResult] = useState<{ ok: boolean; message: string; code?: string } | null>(null);
  const captcha = useCaptcha("web_activate");
  const activation = trpc.keys.activate.useMutation({
    onSettled: captcha.reset,
    onSuccess: data => setResult(data),
    onError: error => setResult({ ok: false, message: error.message }),
  });
  const fingerprint = useMemo(getFingerprint, []);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!captcha.token || activation.isPending || !keyValue.trim()) return;
    setResult(null);
    activation.mutate({ captcha: captcha.token, key: keyValue.trim().toLowerCase(), fingerprint });
  };

  return (
    <section className="activation-card panel-glow">
      <div className="activation-card-head">
        <div className="activation-icon"><KeyRound size={26} /></div>
        <h2>Kích hoạt key</h2>
        <p>Nhập mã 24 ký tự để dùng trên thiết bị này.</p>
      </div>
      <form onSubmit={submit} className="activation-form">
        <label className="field-label" htmlFor="license-key">Mã key</label>
        <div className="key-input-wrap">
          <KeyRound size={18} />
          <input id="license-key" value={keyValue} onChange={event => setKeyValue(event.target.value.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 24))} placeholder="Nhập mã của bạn" maxLength={24} autoComplete="off" spellCheck={false} />
          <span className="input-hint">{keyValue.length}/24</span>
        </div>
        {captcha.widget}
        <Button type="submit" className="activate-button" disabled={!captcha.token || activation.isPending || !keyValue.trim()}>
          {activation.isPending ? <RefreshCw size={16} className="spin" /> : <Zap size={16} />}
          {activation.isPending ? "Đang xác thực..." : "Kích hoạt"}
          
        </Button>
      </form>
      {result && (
        <div className={`activation-result ${result.ok ? "result-success" : "result-error"}`}>
          {result.ok ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <div><strong>{result.ok ? "Kích hoạt thành công" : "Không thể kích hoạt"}</strong><span>{result.message}</span></div>
          <button className="icon-button" onClick={() => setResult(null)} aria-label="Đóng"><X size={15} /></button>
        </div>
      )}
      <div className="activation-footnote"><Fingerprint size={17} /> Mã sẽ gắn với trình duyệt này.</div>
    </section>
  );
}

function AdminLoginPanel({ onClose }: { onClose: () => void }) {
  const [password, setPassword] = useState("");
  const captcha = useCaptcha("admin_login");
  const login = trpc.admin.login.useMutation({
    onError: captcha.reset,
    onSuccess: () => window.location.reload(),
  });

  return <section className="activation-card admin-login-card">
    <button className="back-link" onClick={onClose}>Quay lại kích hoạt</button>
    <div className="activation-card-head">
      <div className="activation-icon"><ShieldCheck size={26} /></div>
      <h2>Đăng nhập</h2>
      <p></p>
    </div>
    <form className="activation-form" onSubmit={event => { event.preventDefault(); if (password && captcha.token && !login.isPending) login.mutate({ password, captcha: captcha.token }); }}>
      <label className="field-label" htmlFor="admin-password">Mật khẩu</label>
      <div className="key-input-wrap"><ShieldCheck size={18} /><input id="admin-password" autoFocus type="password" value={password} maxLength={256} onChange={event => setPassword(event.target.value)} placeholder="Nhập mật khẩu admin" autoComplete="current-password" /></div>
      {captcha.widget}
      <Button className="activate-button" type="submit" disabled={!captcha.token || login.isPending || !password}><LogIn size={18} /> {login.isPending ? "Đang xác thực..." : "Đăng nhập"}</Button>
    </form>
    {login.isError && <div className="activation-result result-error" role="alert"><AlertTriangle size={18} /><div>{login.error.message}</div></div>}
    <div className="activation-footnote"><Clock3 size={17} /> Phiên quản trị hết hạn sau 8 giờ.</div>
  </section>;
}

function PublicLanding() {
  const [showLogin, setShowLogin] = useState(() => new URLSearchParams(window.location.search).get("login") === "admin");
  return <div className="public-page">
    <header className="public-nav shell-width">
      <Logo />
      <button className="login-link" onClick={() => setShowLogin(!showLogin)}>{showLogin ? <KeyRound size={18} /> : <LogIn size={18} />}{showLogin ? "Kích hoạt key" : "Quản trị viên"}</button>
    </header>
    <main className="public-main shell-width">
      <div className="activation-column"><img className="sculpture" alt="" src="/forms/0.webp"/>
        {showLogin ? <AdminLoginPanel onClose={() => setShowLogin(false)} /> : <PublicActivation />}
        {!showLogin && <p className="activation-help">Chưa có key? Liên hệ người cấp license của bạn.</p>}
      </div>

    </main>
    <footer className="public-footer shell-width"><span>© 2026 KeyForge</span><span></span></footer>
  </div>;
}

function StatCard({ label, value, detail, icon: Icon, accent = "violet" }: { label: string; value: string | number; detail: string; icon: typeof Activity; accent?: string }) {
  return <div className={`stat-card accent-${accent}`}><div className="stat-card-top"><span className="stat-label">{label}</span><span className="stat-icon"><Icon size={17} /></span></div><div className="stat-value">{value}</div><div className="stat-detail">{detail}</div></div>;
}

function CreateKeyPanel({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [label, setLabel] = useState("");
  const [maxUses, setMaxUses] = useState("1");
  const [durationDays, setDurationDays] = useState("30");
  const create = trpc.keys.create.useMutation({
    onSuccess: key => {
      void navigator.clipboard.writeText(key.key).then(() => toast.success("Đã tạo và copy key."), () => toast.success("Đã tạo key. Bạn có thể copy trong danh sách."));
      onCreated();
      onClose();
    },
    onError: error => toast.error(error.message),
  });
  return <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}><div className="modal-card" role="dialog" aria-modal="true">
    <div className="modal-head"><div><div className="eyebrow"></div><h2>Tạo key</h2></div><button className="icon-button" aria-label="Đóng" onClick={onClose}><X size={18} /></button></div>
    <p className="modal-copy"></p>
    <div className="form-stack"><div><label className="field-label">Tên key <span>Không bắt buộc</span></label><input className="text-input" value={label} onChange={event => setLabel(event.target.value)} placeholder="Ví dụ: Gói tháng" /></div><div className="form-grid"><div><label className="field-label">Số lượt tối đa</label><input className="text-input" type="number" min="1" value={maxUses} onChange={event => setMaxUses(event.target.value)} /></div><div><label className="field-label">Thời hạn <span>ngày, 0 là vô hạn</span></label><input className="text-input" type="number" min="0" value={durationDays} onChange={event => setDurationDays(event.target.value)} /></div></div></div>
    <div className="modal-actions"><Button variant="outline" onClick={onClose}>Hủy</Button><Button onClick={() => create.mutate({ label: label || undefined, maxUses: Number(maxUses), durationDays: durationDays ? Number(durationDays) : null })} disabled={create.isPending}><Plus size={16} /> {create.isPending ? "Đang tạo..." : "Tạo key"}</Button></div>
  </div></div>;
}

function EditKeyPanel({ keyData, onClose, onSaved }: { keyData: any; onClose: () => void; onSaved: () => void }) {
  const [label, setLabel] = useState(keyData.label ?? "");
  const [maxUses, setMaxUses] = useState(String(keyData.maxUses));
  const [expiresAt, setExpiresAt] = useState(keyData.expiresAt ? new Date(keyData.expiresAt).toISOString().slice(0, 10) : "");
  const update = trpc.keys.update.useMutation({ onSuccess: () => { toast.success("Đã cập nhật license key."); onSaved(); onClose(); }, onError: error => toast.error(error.message) });
  return <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}><div className="modal-card" role="dialog" aria-modal="true">
    <div className="modal-head"><div><div className="eyebrow">CHỈNH SỬA</div><h2>Cập nhật license</h2></div><button className="icon-button" aria-label="Đóng" onClick={onClose}><X size={18} /></button></div>
    <div className="edit-key-preview"><KeyRound size={15} /><code>{keyData.key}</code></div>
    <div className="form-stack"><div><label className="field-label">Nhãn</label><input className="text-input" value={label} onChange={event => setLabel(event.target.value)} /></div><div className="form-grid"><div><label className="field-label">Số lượt tối đa</label><input className="text-input" type="number" min={keyData.usedCount || 1} value={maxUses} onChange={event => setMaxUses(event.target.value)} /></div><div><label className="field-label">Ngày hết hạn</label><input className="text-input" type="date" value={expiresAt} onChange={event => setExpiresAt(event.target.value)} /></div></div></div>
    <div className="modal-actions"><Button variant="outline" onClick={onClose}>Hủy</Button><Button onClick={() => update.mutate({ id: keyData.id, label: label || null, maxUses: Number(maxUses), expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59.000Z`).toISOString() : null })} disabled={update.isPending}><Check size={16} /> {update.isPending ? "Đang lưu..." : "Lưu thay đổi"}</Button></div>
  </div></div>;
}

function DashboardShell({ user }: { user: any }) {
  const [tab, setTab] = useState<DashboardTab>("keys");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [showCreate, setShowCreate] = useState(false);
  const [editKey, setEditKey] = useState<any | null>(null);
  const utils = trpc.useUtils();
  const isAdmin = user?.role === "admin";
  const summary = trpc.keys.summary.useQuery(undefined, { enabled: isAdmin, refetchInterval: 30000 });
  const keyList = trpc.keys.list.useQuery({ search: search || undefined, status: statusFilter === "all" ? undefined : statusFilter }, { enabled: isAdmin });
  const activations = trpc.keys.activations.useQuery(undefined, { enabled: isAdmin });
  const revoke = trpc.keys.revoke.useMutation({ onSuccess: () => { toast.success("Key đã bị vô hiệu hóa."); refresh(); }, onError: error => toast.error(error.message) });
  const unblacklist = trpc.keys.unblacklist.useMutation({ onSuccess: () => { toast.success("Đã khôi phục key."); refresh(); }, onError: error => toast.error(error.message) });
  const resetHwid = trpc.keys.resetHwid.useMutation({ onSuccess: () => { toast.success("Đã reset HWID và lượt redeem của key."); refresh(); }, onError: error => toast.error(error.message) });
  const remove = trpc.keys.remove.useMutation({ onSuccess: () => { toast.success("Đã xóa key và lịch sử activation."); refresh(); }, onError: error => toast.error(error.message) });
  const logout = trpc.auth.logout.useMutation({ onSuccess: () => window.location.reload(), onError: error => toast.error(error.message) });
  const adminLogout = trpc.admin.logout.useMutation({ onSuccess: () => window.location.reload(), onError: error => toast.error(error.message) });

  function refresh() { void utils.keys.list.invalidate(); void utils.keys.summary.invalidate(); void utils.keys.activations.invalidate(); }
  function handleLogout() { if (user?.loginMethod === "password") adminLogout.mutate(); else logout.mutate(); }
  function copyKey(value: string) { navigator.clipboard.writeText(value).then(() => toast.success("Đã copy key."), () => toast.error("Không thể copy key.")); }
  function confirmRevoke(key: any) { if (window.confirm(`Vô hiệu hóa ${key.key}?`)) revoke.mutate({ id: key.id }); }
  function confirmUnblacklist(key: any) { if (window.confirm(`Mở khóa ${key.key}?`)) unblacklist.mutate({ id: key.id }); }
  function confirmResetHwid(key: any) { if (window.confirm(`Đặt lại thiết bị và số lượt dùng của ${key.key}?`)) resetHwid.mutate({ id: key.id }); }
  function confirmRemove(key: any) { if (window.confirm(`Xóa vĩnh viễn ${key.key} và toàn bộ lịch sử?`)) remove.mutate({ id: key.id }); }

  if (!isAdmin) {
    return <div className="public-page"><header className="public-nav shell-width"><Logo /><div className="nav-status"><span className="status-dot dot-active" /> SIGNED IN</div><button className="login-link" onClick={handleLogout}><LogOut size={15} /> Log out</button></header><main className="public-main shell-width"><div className="access-denied"><div className="access-denied-icon"><Users size={25} /></div><div><div className="eyebrow">ADMIN ACCESS REQUIRED</div><h1>Workspace not provisioned.</h1><p>Tài khoản <strong>{user?.email || user?.name || "này"}</strong> đã đăng nhập nhưng chưa có quyền admin trong KeyForge.</p></div></div><PublicActivation /></main></div>;
  }

  const navItems: { id: DashboardTab; label: string; icon: typeof LayoutDashboard }[] = [{ id: "keys", label: "Ví key", icon: KeyRound }, { id: "overview", label: "Thống kê", icon: BarChart3 }, { id: "activity", label: "Lịch sử", icon: Activity }, { id: "files", label: "Kho file", icon: FileUp }];
  return <div className="app-shell">
    <header className="workspace-header">
      <div className="workspace-header-inner">
        <Logo />
        <nav className="workspace-nav" aria-label="Điều hướng quản trị">{navItems.map(item => <button key={item.id} className={tab === item.id ? "active" : ""} aria-current={tab === item.id ? "page" : undefined} onClick={() => setTab(item.id)}><item.icon size={19}/><span>{item.label}</span></button>)}</nav>
        <button className="account-row" onClick={handleLogout} title="Đăng xuất"><span className="user-avatar">{(user.name || "A").slice(0,1).toUpperCase()}</span><span className="account-copy"><strong>{user.name || "Admin"}</strong><small>Đăng xuất</small></span><LogOut size={17}/></button>
      </div>
    </header>
    <main className="dashboard-main">
      <div className="dashboard-header">
        <h1>{navItems.find(item => item.id === tab)?.label}{tab==="keys"&&summary.data&&<small>{summary.data.total}</small>}</h1>
        {tab !== "files" && <div className="header-actions"><Button variant="outline" title="Làm mới" aria-label="Làm mới dữ liệu" onClick={refresh}><RefreshCw size={17}/></Button><Button onClick={() => setShowCreate(true)}><Plus size={19}/> Tạo key</Button></div>}
      </div>
      {(summary.isError || keyList.isError || activations.isError) && <div className="content-wrap"><div className="activation-result result-error"><AlertTriangle size={18}/> Không thể tải dữ liệu. Kiểm tra kết nối hoặc đăng nhập lại. <button className="text-button" onClick={refresh}>Thử lại</button></div></div>}
      {tab === "overview" && <Overview summary={summary.data} activations={activations.data ?? []} onViewKeys={() => setTab("keys")} />}
      {tab === "keys" && <KeysView summary={summary.data} keys={keyList.data ?? []} search={search} setSearch={setSearch} statusFilter={statusFilter} setStatusFilter={setStatusFilter} onCopy={copyKey} onEdit={setEditKey} onRevoke={confirmRevoke} onUnblacklist={confirmUnblacklist} onResetHwid={confirmResetHwid} onRemove={confirmRemove} isLoading={keyList.isLoading} />}
      {tab === "activity" && <ActivityView activations={activations.data ?? []} keys={keyList.data ?? []} />}
      {tab === "files" && <FilesView />}
    </main>
    {showCreate && <CreateKeyPanel onClose={() => setShowCreate(false)} onCreated={refresh} />}
    {editKey && <EditKeyPanel keyData={editKey} onClose={() => setEditKey(null)} onSaved={refresh} />}
  </div>;
}

function Overview({ summary, activations, onViewKeys }: { summary: any; activations: any[]; onViewKeys: () => void }) {
  const stats = summary?.byStatus ?? { unactivated: 0, active: 0, exhausted: 0, expired: 0, revoked: 0 };
  const statuses = ["active", "unactivated", "exhausted", "expired", "revoked"] as const;
  const total = summary?.total ?? 0;
  return <div className="content-wrap overview-content">
    <div className="stats-grid">
      <StatCard label="Tổng số key" value={summary?.total ?? "—"} detail="License trong hệ thống" icon={KeyRound} accent="violet"/>
      <StatCard label="Lượt kích hoạt" value={summary?.totalUses ?? "—"} detail={`${summary?.activationRate ?? 0}% lượt đã sử dụng`} icon={Zap} accent="blue"/>
      <StatCard label="Có thể sử dụng" value={summary ? stats.unactivated + stats.active : "—"} detail="Key còn lượt và hiệu lực" icon={CheckCircle2} accent="green"/>
      <StatCard label="Cần kiểm tra" value={summary ? stats.expired + stats.revoked : "—"} detail="Hết hạn hoặc vô hiệu hóa" icon={AlertTriangle} accent="orange"/>
    </div>
    <div className="overview-grid">
      <section className="panel distribution-panel"><div className="panel-header"><div><h2>Trạng thái license</h2><p>Phân bổ theo số lượng key</p></div><BarChart3 size={22}/></div>
        <div className="breakdown">
          <div className="ring-chart" style={{background:total?"conic-gradient("+statuses.map((st,i)=>"var(--tone"+i+") "+statuses.slice(0,i).reduce((n,k)=>n+stats[k],0)/total*100+"% "+statuses.slice(0,i+1).reduce((n,k)=>n+stats[k],0)/total*100+"%").join(",")+")":"var(--border)"}}>
            <div><strong>{total}</strong>license</div>
          </div>
          <div className="distribution-list">{statuses.map((st,i)=><div className="distribution-row" key={st}><div><span className="status-dot" style={{background:"var(--tone"+i+")"}}/>{statusMeta[st].label}<strong>{stats[st]}</strong></div></div>)}</div>
        </div>
      </section>
      <section className="panel recent-panel"><div className="panel-header"><div><h2>Kích hoạt gần đây</h2><p>Thiết bị mới nhất</p></div><button className="text-button" onClick={onViewKeys}>Xem key</button></div>
        {activations.length === 0 ? <EmptyState icon={Activity} title="Chưa có lượt kích hoạt" copy="Các thiết bị đã kích hoạt sẽ xuất hiện ở đây."/> : <div className="activity-list">{activations.slice(0,6).map((item:any) => <div className="activity-row" key={item.id}><span className="activity-icon"><Fingerprint size={19}/></span><div><strong>Đã kích hoạt</strong><span>{item.fingerprint}</span></div><time>{formatDate(item.createdAt,true)}</time></div>)}</div>}
      </section>
    </div>
  </div>;
}

function KeysView({ summary, keys, search, setSearch, statusFilter, setStatusFilter, onCopy, onEdit, onRevoke, onUnblacklist, onResetHwid, onRemove, isLoading }: { summary:any; keys: any[]; search: string; setSearch: (value: string) => void; statusFilter: StatusFilter; setStatusFilter: (value: StatusFilter) => void; onCopy: (value: string) => void; onEdit: (key: any) => void; onRevoke: (key: any) => void; onUnblacklist: (key: any) => void; onResetHwid: (key: any) => void; onRemove: (key: any) => void; isLoading: boolean }) {
  const [compact,setCompact]=useState(()=>{try{return localStorage.getItem("kf-view")==="list"}catch{return false}});
  function view(list:boolean){setCompact(list);try{localStorage.setItem("kf-view",list?"list":"grid")}catch{}}
  const [open,setOpen]=useState<number|null>(null);
  const tabs = ["all","active","unactivated","expired","exhausted","revoked"] as const;
  return <div className="content-wrap">
    <div className="page-toolbar">
      <div className="search-box"><Search size={17}/><input type="search" aria-label="Tìm key hoặc nhãn" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Tìm tên hoặc mã key"/></div>
      <label className="filter-wrap"><select className="filter-select" aria-label="Lọc trạng thái" value={statusFilter} onChange={e=>setStatusFilter(e.target.value as StatusFilter)}>{tabs.map(t=><option key={t} value={t}>{t==="all"?"Tất cả":statusMeta[t].label} ({(t==="all"?summary?.total:summary?.byStatus[t])??0})</option>)}</select><ChevronDown size={16}/></label>
      <div className="switch-view"><button aria-pressed={!compact} aria-label="Dạng thẻ" title="Dạng thẻ" onClick={()=>view(false)}><LayoutGrid size={17}/></button><button aria-pressed={compact} aria-label="Danh sách" title="Danh sách" onClick={()=>view(true)}><List size={19}/></button></div>
    </div>
    {isLoading ? <div className="panel table-loading"><RefreshCw className="spin" size={18}/> Đang tải license...</div> : keys.length === 0 ? <div className="panel"><EmptyState icon={KeyRound} title="Không tìm thấy license" copy="Thử từ khóa khác hoặc tạo key mới."/></div> : <div className={compact?"wallet compact":"wallet"}>
      {keys.map(key=><article className={"pass tint"+((key.id-1)%6)} key={key.id}>
        <div className="face">
          <img className="form-art" loading="lazy" alt="" src={"/forms/"+((key.id-1)%6)+".webp"}/>
          <StatusBadge status={key.status}/>
          <button className="icon-button expand" aria-label={"Tùy chọn "+(key.label||"key")} aria-expanded={open===key.id} onClick={()=>setOpen(open===key.id?null:key.id)}>{open===key.id?<X size={18}/>:<MoreHorizontal size={20}/>}</button>
          <div className="identity">
            <button className="key-name" title={key.label||"Key chưa đặt tên"} onClick={()=>onEdit(key)}>{key.label||"Key chưa đặt tên"}</button>
            <button className="copy-code" aria-label={"Sao chép key "+(key.label||"")} title="Sao chép toàn bộ key" onClick={()=>onCopy(key.key)}><code>{key.key.slice(0,6)} ···· {key.key.slice(-4)}</code><Copy size={15}/></button>
          </div>
          <div className="balance"><div><small>Đã dùng</small><strong>{key.usedCount} / {key.maxUses}</strong></div>
          <div><small>Hết hạn</small><strong>{key.expiresAt?new Date(key.expiresAt).toLocaleDateString("vi-VN"):"Không giới hạn"}</strong></div></div>
        </div>
        {open===key.id&&<div className="details"><div><code>{key.key}</code><small>Tạo ngày {formatDate(key.createdAt)}</small></div>
        <div className="row-actions"><button className="row-action" title="Chỉnh sửa" aria-label="Edit key" onClick={() => onEdit(key)}><Pencil size={17}/> Sửa</button><button className="row-action" title="Reset HWID" onClick={() => onResetHwid(key)}><RefreshCw size={17}/> Đặt lại</button>{key.status !== "revoked" ? <button className="row-action danger" title="Vô hiệu hóa" aria-label="Blacklist key" onClick={() => onRevoke(key)}><X size={17}/></button> : <button className="row-action" title="Khôi phục" aria-label="Unblacklist key" onClick={() => onUnblacklist(key)}><Check size={17}/></button>}<button className="row-action danger" title="Xóa key" aria-label="Delete key" onClick={() => onRemove(key)}><Trash2 size={17}/></button></div>
    </div>}</article>)}</div>}
  </div>;
}

function ActivityView({ activations }: { activations: any[]; keys: any[] }) {
  return <div className="content-wrap"><div className="page-toolbar"><div className="result-count"><strong>{activations.length}</strong> lượt kích hoạt gần đây</div></div><section className="panel activity-table-panel">{activations.length === 0 ? <EmptyState icon={Activity} title="Chưa có hoạt động" copy="Lượt kích hoạt sẽ được ghi nhận tự động."/> : <div className="audit-list">{activations.map((item:any) => <article className="audit-row" key={item.id}><div className="audit-icon"><Fingerprint size={20}/></div><div className="audit-main"><strong>Đã kích hoạt</strong><code>{item.fingerprint}</code><span>{item.ipAddress || "Không có IP"}</span></div><time>{formatDate(item.createdAt,true)}</time></article>)}</div>}</section></div>;
}

function EmptyState({ icon: Icon, title, copy }: { icon: typeof Activity; title: string; copy: string }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={20} /></span><strong>{title}</strong><span>{copy}</span></div>;
}

function CodeEditorPanel({ file, onClose, onSaved }: { file: { id: string; name: string; content?: string } | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(file?.name ?? "script.lua");
  const [content, setContent] = useState(file?.content ?? "");
  const [busy, setBusy] = useState(Boolean(file?.id));
  const [readError, setReadError] = useState("");
  const [retry, setRetry] = useState(0);
  const isEditing = Boolean(file?.id);

  useEffect(() => {
    if (!file?.id) return;
    setBusy(true);
    setReadError("");
    let cancelled = false;
    void fetch(`/api/files/admin/${file.id}/content`, { credentials: "include" })
      .then(async response => {
        const data = await response.json() as { content?: string; error?: string };
        if (!response.ok || typeof data.content !== "string") throw new Error(data.error || "Không thể đọc nội dung file.");
        if (!cancelled) setContent(data.content ?? "");
      })
      .catch(error => { if (!cancelled) setReadError(error instanceof Error ? error.message : "Không thể đọc nội dung file."); })
      .finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
  }, [file?.id, retry]);

  async function save() {
    if (busy || readError) return;
    const trimmedName = name.trim();
    if (!trimmedName) return toast.error("Nhập tên file.");
    if (!content) return toast.error("Code không được để trống.");
    if (new TextEncoder().encode(content).length > 10 * 1024 * 1024) return toast.error("Code tối đa 10 MB.");
    setBusy(true);
    try {
      const endpoint = isEditing ? `/api/files/admin/${file!.id}/content` : "/api/files/upload";
      const response = await fetch(endpoint, { method: isEditing ? "PUT" : "POST", credentials: "include", headers: { "X-KeyForge-Request": "1", "Content-Type": "text/plain; charset=utf-8", "X-File-Name": trimmedName }, body: content });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Không thể lưu code.");
      toast.success(isEditing ? "Đã cập nhật và upload lại code." : "Đã paste code và upload thành công.");
      onSaved();
      onClose();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Không thể lưu code."); }
    finally { setBusy(false); }
  }

  return <Editor.Root open onOpenChange={open => { if (!open) onClose(); }}>
    <Editor.Portal>
      <Editor.Overlay className="modal-backdrop editor-overlay">
        <Editor.Content className="modal-card code-editor-modal" onOpenAutoFocus={event => event.preventDefault()}>
    <div className="modal-head"><div><div className="eyebrow"><Code2 size={13} /> {isEditing ? "CHỈNH SỬA FILE" : "DÁN MÃ NGUỒN"}</div><Editor.Title>{isEditing ? "Chỉnh sửa mã nguồn" : "Tạo file mới"}</Editor.Title></div><button className="icon-button" onClick={onClose} aria-label="Đóng"><X size={18} /></button></div>
    <Editor.Description className="modal-copy">Dung lượng tối đa 10 MB.</Editor.Description>
    {readError && <div role="alert" className="activation-result result-error">{readError} <button onClick={() => setRetry(n => n + 1)}>Thử lại</button></div>}
    <div className="form-stack"><div><label className="field-label">Tên tệp <span>.lua / .js / .txt...</span></label><input aria-label="Tên tệp" className="text-input" value={name} onChange={event => setName(event.target.value)} placeholder="script.lua" disabled={busy || !!readError} /></div><div><label className="field-label">Mã nguồn</label><textarea className="code-editor-textarea" value={content} onChange={event => setContent(event.target.value)} placeholder="Dán source code vào đây..." spellCheck={false} disabled={busy || !!readError} aria-label="Mã nguồn" /></div></div>
    <div className="code-editor-footer"><span>{content.length.toLocaleString("vi-VN")} ký tự</span><div className="modal-actions"><Button variant="outline" onClick={onClose}>Hủy</Button><Button onClick={() => void save()} disabled={busy || !!readError || !content.trim()}>{busy ? <RefreshCw size={16} className="spin" /> : isEditing ? <Save size={16} /> : <ClipboardPaste size={16} />} {busy ? "Đang xử lý..." : isEditing ? "Lưu và tải lên" : "Tải lên"}</Button></div></div>
        </Editor.Content>
      </Editor.Overlay>
    </Editor.Portal>
  </Editor.Root>;
}

function FilesView() {
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<{ id: string; name: string } | null | "new">(null);
  const [files, setFiles] = useState<Array<{ id: string; name: string; rawPath: string; size: number; enabled: boolean }>>([]);
  const [loading, setLoading] = useState(true);
  async function loadFiles() {
    setLoading(true);
    try {
      const response = await fetch("/api/files/admin/list", { credentials: "include" });
      if (!response.ok) throw new Error("Không thể tải danh sách file.");
      setFiles(await response.json());
    } catch (error) { toast.error(error instanceof Error ? error.message : "Không thể tải danh sách file."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void loadFiles(); }, []);
  async function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = "";
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { toast.error("File tối đa 10 MB."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/files/upload", { method: "POST", credentials: "include", headers: { "X-KeyForge-Request": "1", "Content-Type": file.type || "text/plain", "X-File-Name": file.name }, body: file });
      const data = await response.json() as { name?: string; rawPath?: string; size?: number; error?: string };
      if (!response.ok || !data.rawPath || !data.name || typeof data.size !== "number") throw new Error(data.error || "Upload thất bại.");
      toast.success("Upload thành công."); await loadFiles();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Upload thất bại."); }
    finally { setBusy(false); }
  }
  async function toggle(file: typeof files[number]) {
    try {
      const response = await fetch(`/api/files/admin/${file.id}/toggle`, { method: "POST", credentials: "include", headers: { "X-KeyForge-Request": "1" } });
      const data = await response.json() as { enabled?: boolean; error?: string };
      if (!response.ok || typeof data.enabled !== "boolean") throw new Error(data.error || "Không thể đổi trạng thái file.");
      setFiles(current => current.map(item => item.id === file.id ? { ...item, enabled: data.enabled! } : item));
      toast.success(data.enabled ? "Đã bật load file." : "Đã tắt load file.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Không thể đổi trạng thái file."); }
  }
  async function remove(file: typeof files[number]) {
    if (!window.confirm(`Xóa vĩnh viễn file ${file.name}? Raw link sẽ ngừng hoạt động.`)) return;
    try {
      const response = await fetch(`/api/files/admin/${file.id}`, { method: "DELETE", credentials: "include", headers: { "X-KeyForge-Request": "1" } });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Không thể xóa file.");
      setFiles(current => current.filter(item => item.id !== file.id));
      toast.success("Đã xóa file và raw link.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Không thể xóa file."); }
  }
  function copyLoader(rawPath: string) {
    const url = new URL(rawPath, window.location.origin).toString();
    const snippet = `loadstring(game:HttpGet(${JSON.stringify(url)}))()`;
    void navigator.clipboard.writeText(snippet).then(() => toast.success("Đã copy loader."), () => toast.error("Không thể copy loader."));
  }
  const activeCount = files.filter(file => file.enabled).length;
  return <div className="content-wrap raw-files-page"><div className="raw-files-hero"><div><div className="eyebrow"><FileUp size={13} /> KHO FILE</div><h2>Quản lý file của bạn</h2><p>Tải file từ máy hoặc dán mã nguồn. Bật hoặc tắt quyền truy cập raw link.</p></div><div className="raw-upload-actions"><Button variant="outline" aria-label="Làm mới kho file" onClick={() => void loadFiles()} disabled={loading}><RefreshCw size={16}/></Button><Button onClick={() => setEditor("new")}><ClipboardPaste size={16} /> Dán mã</Button><label className="raw-upload-zone" htmlFor="raw-upload"><FileUp size={21} /><div><strong>{busy ? "Đang upload..." : "Tải file lên"}</strong><span>Text/code · tối đa 10 MB</span></div><input id="raw-upload" type="file" accept=".txt,.lua,.js,.ts,.json,.css,.html,.md,.xml,.yml,.yaml" onChange={upload} disabled={busy} /></label></div></div><div className="raw-files-stats"><div className="raw-stat"><span>TỔNG FILE</span><strong>{files.length}</strong></div><div className="raw-stat"><span>ĐANG BẬT</span><strong>{activeCount}</strong></div><div className="raw-stat"><span>ĐANG TẮT</span><strong>{files.length - activeCount}</strong></div></div><section className="raw-list-panel"><div className="raw-list-head"><div><div className="panel-kicker">DANH SÁCH FILE</div><h2>File đã tải lên</h2></div><span>{files.length} file{files.length === 1 ? "" : "s"}</span></div>{loading ? <div className="table-loading"><RefreshCw className="spin" size={17} /> Đang tải file...</div> : files.length === 0 ? <EmptyState icon={FileUp} title="Chưa có file" copy="Tải file hoặc dán mã nguồn đầu tiên." /> : <div className="raw-file-list">{files.map(file => <div key={file.id} className="raw-file-card" style={{ opacity: file.enabled ? 1 : .58 }}><span className="raw-file-icon"><FileUp size={16} /></span><div><div className="raw-file-name"><span className={`status-dot ${file.enabled ? "dot-active" : "dot-danger"}`} /><strong>{file.name}</strong></div><span className="raw-file-meta">{Math.ceil(file.size / 1024)} KB · {new URL(file.rawPath, window.location.origin).toString()}</span></div><div className="raw-file-actions"><button className="raw-action" onClick={() => void navigator.clipboard.writeText(new URL(file.rawPath, window.location.origin).toString()).then(() => toast.success("Đã copy raw link."), () => toast.error("Không thể copy raw link."))}><Copy size={14}/> Raw link</button><button className="raw-action" onClick={() => copyLoader(file.rawPath)}><TerminalSquare size={13} /> Copy loader</button><button className="raw-action" onClick={() => setEditor({ id: file.id, name: file.name })}><Pencil size={13} /> Edit</button><button className="raw-action" onClick={() => void toggle(file)}>{file.enabled ? "Tắt" : "Bật"}</button><button className="raw-action raw-action-danger" onClick={() => void remove(file)}>Xóa</button></div></div>)}</div>}</section>{editor && <CodeEditorPanel file={editor === "new" ? null : editor} onClose={() => setEditor(null)} onSaved={() => void loadFiles()} />}</div>;
}

export default function Home() {
  const { data: user, isLoading, isError, refetch } = trpc.auth.me.useQuery(undefined, { retry: false });
  if (isError) return <div className="loading-screen"><Logo /><span>Không thể kết nối máy chủ.</span><Button onClick={() => void refetch()}>Thử lại</Button></div>;
  if (isLoading) return <div className="loading-screen"><Logo /><RefreshCw className="spin" size={18} /><span>Đang tải...</span></div>;
  if (user) return <DashboardShell user={user} />;
  return <PublicLanding />;
}
