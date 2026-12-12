"use client";

import type { FormEvent, ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { api, authApi } from "../api";
import { useSession } from "../components/SessionProvider";
import type {
  AdminUser, AnalysisResult, DashboardData, ImportBatch, ImportPreview, PageResult, PropertyRecord, Role, SessionUser,
} from "../types";

type User = SessionUser;

function errorMessage(error: unknown, fallback = "Request failed") {
  return error instanceof Error ? error.message : fallback;
}

function NavLink({ href, children }: { href: string; children: ReactNode }) {
  const pathname = usePathname();
  const active = pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
  return <Link className={active ? "active" : ""} href={href}>{children}</Link>;
}

function Layout({ user, children }: { user: User; children: ReactNode }) {
  const admin = user.role === "Admin" || user.role === "Super Admin";
  const { logout } = useSession();
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" href={admin ? "/admin" : "/dashboard"}><span className="brand-mark">A</span> Assessment Review</Link>
        <nav>
          {admin ? (
            <>
              <NavLink href="/admin">Overview</NavLink>
              <NavLink href="/admin/users">Users</NavLink>
              <NavLink href="/admin/properties">Properties</NavLink>
              <NavLink href="/admin/imports">Datasets</NavLink>
            </>
          ) : (
            <>
              <NavLink href="/dashboard">Dashboard</NavLink>
              <NavLink href="/properties">Properties</NavLink>
            </>
          )}
        </nav>
        <div className="account">
          <strong>{user.full_name}</strong>
          <span>{user.role}</span>
          <button className="link-button" onClick={logout}>Sign out</button>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}

export function ProtectedPage({ children, adminOnly = false }: { children: ReactNode; adminOnly?: boolean }) {
  const { user, checking } = useSession();
  const router = useRouter();
  const isAdmin = user?.role === "Admin" || user?.role === "Super Admin";

  useEffect(() => {
    if (!checking && !user) router.replace("/login");
    else if (!checking && adminOnly && !isAdmin) router.replace("/dashboard");
  }, [adminOnly, checking, isAdmin, router, user]);

  if (checking || !user || (adminOnly && !isAdmin)) return <div className="loading full">Loading...</div>;
  return <Layout user={user}>{children}</Layout>;
}

export function AuthForm({ register }: { register: boolean }) {
  const router = useRouter();
  const { refreshUser } = useSession();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    const data = new FormData(event.currentTarget);
    try {
      if (register) {
        await authApi.register(String(data.get("full_name")), String(data.get("email")), String(data.get("password")), String(data.get("role")));
        router.push("/login");
      } else {
        const result = await authApi.login(String(data.get("email")), String(data.get("password")));
        localStorage.setItem("access_token", result.access_token);
        localStorage.setItem("refresh_token", result.refresh_token);
        const sessionUser = await authApi.me();
        await refreshUser();
        router.push(sessionUser.role === "Admin" || sessionUser.role === "Super Admin" ? "/admin" : "/dashboard");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        <Link className="brand centered" href="/"><span className="brand-mark">A</span> Assessment Review</Link>
        <h1>{register ? "Create account" : "Welcome back"}</h1>
        {register && <label>Full name<input name="full_name" required minLength={2} /></label>}
        <label>Email<input name="email" type="email" required /></label>
        <label>Password<input name="password" type="password" required minLength={register ? 10 : 1} /></label>
        {register && (
          <label>Account role<select name="role"><option>Property Owner</option><option>Consultant</option></select></label>
        )}
        {error && <div className="alert error" role="alert">{error}</div>}
        <button className="primary" disabled={loading}>{loading ? "Please wait..." : register ? "Create account" : "Sign in"}</button>
        <p>{register ? "Already have an account?" : "New to the platform?"} <Link href={register ? "/login" : "/register"}>{register ? "Sign in" : "Create account"}</Link></p>
      </form>
    </div>
  );
}

export function DashboardPage() {
  const { user } = useSession();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<DashboardData>("/api/v1/dashboard").then(setData).catch(err => setError(errorMessage(err))); }, []);
  if (error) return <div className="page"><div className="alert error" role="alert">{error}</div></div>;
  if (!data) return <div className="loading">Loading dashboard...</div>;
  return (
    <div className="page">
      <div className="page-heading"><div><span className="eyebrow">Portfolio overview</span><h1>Good to see you, {user?.full_name.split(" ")[0]}</h1></div><Link className="primary" href="/properties/new">Add property</Link></div>
      <div className="kpis">
        <Kpi label="Registered properties" value={data.registered_properties} />
        <Kpi label="Under assessment" value={data.under_assessment} />
        <Kpi label="Completed analyses" value={data.completed_analyses} />
        <Kpi label="Potential opportunities" value={data.potential_appeal_opportunities} />
      </div>
      <section className="panel"><div className="panel-heading"><h2>Recent activity</h2></div>
        {data.recent_activity.length ? <div className="activity">{data.recent_activity.map((item, i) => <div key={i}><span className="activity-dot" /><div><strong>{item.label}</strong><small>{new Date(item.created_at).toLocaleString()}</small></div></div>)}</div> : <div className="empty"><h3>Add your first property</h3><p>Enter the assessment details to begin a transparent review.</p><Link href="/properties/new">Add property</Link></div>}
      </section>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: number }) {
  return <div className="kpi"><span>{label}</span><strong>{value}</strong></div>;
}

export function PropertiesPage() {
  const [items, setItems] = useState<PropertyRecord[]>([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = () => {
    setError("");
    setLoading(true);
    return api<PageResult<PropertyRecord>>(`/api/v1/properties?search=${encodeURIComponent(search)}&size=100`)
      .then(data => setItems(data.items))
      .catch(err => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    api<PageResult<PropertyRecord>>("/api/v1/properties?size=100")
      .then(data => setItems(data.items))
      .catch(err => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  }, []);
  return (
    <div className="page">
      <div className="page-heading"><div><span className="eyebrow">Property portfolio</span><h1>Properties</h1></div><Link className="primary" href="/properties/new">Add property</Link></div>
      <div className="toolbar"><input aria-label="Search properties" placeholder="Search name, address or parcel ID" value={search} onChange={e => setSearch(e.target.value)} /><button onClick={load}>Search</button></div>
      {error && <div className="alert error" role="alert">{error}</div>}
      <div className="panel table-wrap">
        {loading ? <div className="loading">Loading properties...</div> : items.length ? <table><thead><tr><th>Property</th><th>Location</th><th>Type</th><th>Assessed value</th><th></th></tr></thead><tbody>{items.map(p => <tr key={p.id}><td><strong>{p.name}</strong><small>{p.parcel_id || "No parcel ID"}</small></td><td>{p.address}<small>{p.city}, {p.state} {p.postal_code}</small></td><td>{p.property_type}</td><td>{formatMoney(p.current_assessed_value, p.currency)}</td><td><Link href={`/properties/${p.id}`}>View</Link></td></tr>)}</tbody></table> : error ? null : <div className="empty"><h3>No registered properties</h3><p>Add a property to track its assessment and run a preliminary analysis.</p></div>}
      </div>
    </div>
  );
}

function formatMoney(value: number, currency = "USD") {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
}

export function PropertyFormPage() {
  const router = useRouter();
  const { id } = useParams<{ id?: string }>();
  const [existing, setExisting] = useState<PropertyRecord | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => { if (id) api<PropertyRecord>(`/api/v1/properties/${id}`).then(setExisting).catch(err => setError(errorMessage(err))); }, [id]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setSuccess(""); setLoading(true);
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    const payload = {
      ...data,
      building_area: Number(data.building_area),
      land_area: data.land_area ? Number(data.land_area) : null,
      year_built: data.year_built ? Number(data.year_built) : null,
      current_assessed_value: Number(data.current_assessed_value),
      current_annual_tax: data.current_annual_tax ? Number(data.current_annual_tax) : null,
      assessment_year: Number(data.assessment_year),
    };
    try {
      if (id) await api(`/api/v1/properties/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
      else await api("/api/v1/properties", { method: "POST", body: JSON.stringify(payload) });
      setSuccess(id ? "Property updated successfully." : "Property registered successfully.");
      setTimeout(() => router.push(id ? `/properties/${id}` : "/properties"), 700);
    } catch (err) { setError(errorMessage(err, "Could not save property")); }
    finally { setLoading(false); }
  }
  const v = (name: keyof PropertyRecord, fallback: string | number = "") => {
    const value = existing?.[name];
    return typeof value === "string" || typeof value === "number" ? value : fallback;
  };
  return (
    <div className="page narrow">
      <div className="page-heading"><div><span className="eyebrow">{id ? "Property details" : "New record"}</span><h1>{id ? "Edit property" : "Add a property"}</h1></div></div>
      {error && <div className="alert error" role="alert">{error}</div>}
      {success && <div className="alert success" role="status">{success}</div>}
      <form className="panel form-grid" onSubmit={submit}>
        <label className="span-2">Property name or identifier<input name="name" defaultValue={v("name")} required minLength={2} /></label>
        <label className="span-2">Street address<input name="address" defaultValue={v("address")} required /></label>
        <label>City<input name="city" defaultValue={v("city")} required /></label>
        <label>State / jurisdiction<input name="state" defaultValue={v("state")} required /></label>
        <label>Postal code<input name="postal_code" defaultValue={v("postal_code")} required /></label>
        <label>Property type<select name="property_type" defaultValue={v("property_type", "Office")}><option>Office</option><option>Retail</option><option>Industrial</option><option>Multifamily</option><option>Mixed Use</option><option>Other</option></select></label>
        <label>Building area (sq ft)<input name="building_area" type="number" min="1" step="0.01" defaultValue={v("building_area")} required /></label>
        <label>Land area (sq ft)<input name="land_area" type="number" min="1" step="0.01" defaultValue={v("land_area")} /></label>
        <label>Year built<input name="year_built" type="number" min="1800" max="2100" defaultValue={v("year_built")} /></label>
        <label>Parcel / assessor ID<input name="parcel_id" defaultValue={v("parcel_id")} /></label>
        <label>Assessment year<input name="assessment_year" type="number" min="1900" max="2100" defaultValue={v("assessment_year", new Date().getFullYear())} required /></label>
        <label>Current assessed value<input name="current_assessed_value" type="number" min="0.01" step="0.01" defaultValue={v("current_assessed_value")} required /></label>
        <label>Annual property tax<input name="current_annual_tax" type="number" min="0" step="0.01" defaultValue={v("current_annual_tax")} /></label>
        <input type="hidden" name="currency" value="USD" /><input type="hidden" name="area_unit" value="sq ft" />
        <div className="form-actions span-2"><Link className="secondary" href="/properties">Cancel</Link><button className="primary" disabled={loading}>{loading ? "Saving..." : id ? "Save changes" : "Register property"}</button></div>
      </form>
    </div>
  );
}

export function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [property, setProperty] = useState<PropertyRecord | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => { api<PropertyRecord>(`/api/v1/properties/${id}`).then(setProperty).catch(err => setError(errorMessage(err))); }, [id]);
  async function runAnalysis() {
    setError(""); setLoading(true);
    try { setAnalysis(await api<AnalysisResult>(`/api/v1/properties/${id}/analyses`, { method: "POST" })); }
    catch (err) { setError(errorMessage(err, "Analysis failed")); }
    finally { setLoading(false); }
  }
  async function removeProperty() {
    if (!window.confirm("Deactivate this property? It will no longer appear in your portfolio.")) return;
    try { await api(`/api/v1/properties/${id}`, { method: "DELETE" }); router.push("/properties"); }
    catch (err) { setError(errorMessage(err, "Could not deactivate property")); }
  }
  if (!property) return <div className="loading">{error || "Loading property..."}</div>;
  return (
    <div className="page">
      <div className="page-heading"><div><span className="eyebrow">Property record</span><h1>{property.name}</h1></div><div className="heading-actions"><Link className="secondary" href={`/properties/${id}/edit`}>Edit</Link><button className="danger" onClick={removeProperty}>Deactivate</button></div></div>
      {error && <div className="alert error" role="alert">{error}</div>}
      <div className="kpis detail-kpis"><Kpi label="Assessed value" value={property.current_assessed_value} /><Kpi label="Building area" value={property.building_area} /><Kpi label="Assessment year" value={property.assessment_year} /><Kpi label="Annual tax" value={property.current_annual_tax || 0} /></div>
      <div className="detail-grid">
        <section className="panel"><div className="panel-heading"><h2>Record details</h2></div><dl><dt>Address</dt><dd>{property.address}, {property.city}, {property.state} {property.postal_code}</dd><dt>Property type</dt><dd>{property.property_type}</dd><dt>Parcel / assessor ID</dt><dd>{property.parcel_id || "Not provided"}</dd><dt>Year built</dt><dd>{property.year_built || "Not provided"}</dd></dl></section>
        <section className="panel analysis-launch"><div className="panel-heading"><h2>Valuation screening</h2></div><p>Compare this assessment with active imported records using the documented assessed-value methodology.</p><button className="primary" onClick={runAnalysis} disabled={loading}>{loading ? "Running analysis..." : "Run analysis"}</button></section>
      </div>
      {analysis && <AnalysisResults analysis={analysis} />}
    </div>
  );
}

function AnalysisResults({ analysis }: { analysis: AnalysisResult }) {
  const benchmark = analysis.benchmark;
  return (
    <section className="panel analysis-results">
      <div className="panel-heading"><h2>Comparable assessment analysis</h2><span className={`badge ${analysis.evidence_quality.toLowerCase()}`}>{analysis.evidence_quality} evidence</span></div>
      <div className="kpis">
        <Kpi label="Low benchmark" value={benchmark.low || 0} /><Kpi label="Central benchmark" value={benchmark.central || 0} /><Kpi label="High benchmark" value={benchmark.high || 0} /><Kpi label="Potential difference" value={analysis.potential_difference || 0} />
      </div>
      {analysis.percentage_difference !== null && <p className="method-note">Screening difference: <strong>{analysis.percentage_difference}%</strong> against the subject assessed value.</p>}
      {analysis.comparable_count < 3 ? <div className="alert warning">Insufficient evidence: at least three suitable comparables are required. No appeal recommendation is made.</div> : <div className="alert warning">Preliminary screening indicator only. This does not establish overassessment or a legally valid appeal.</div>}
      <h3>Comparable records</h3>
      {analysis.comparables.length ? <div className="table-wrap"><table><thead><tr><th>Property</th><th>Type</th><th>Area</th><th>Assessed value</th><th>Similarity</th><th>Why comparable</th></tr></thead><tbody>{analysis.comparables.map(c => <tr key={c.record_id}><td><strong>{c.address || c.source_record_id || "Source record"}</strong><small>{c.source_name}</small></td><td>{c.property_type}</td><td>{c.building_area ? `${c.building_area.toLocaleString()} sq ft` : "Missing"}</td><td>{formatMoney(c.assessed_value ?? 0)}</td><td>{c.similarity_score ?? "—"}{c.similarity_score === undefined ? "" : "%"}</td><td><ul className="reason-list">{c.reasons?.map((reason, i) => <li key={i}>{reason}</li>)}</ul></td></tr>)}</tbody></table></div> : <div className="empty"><h3>No reliable comparables found</h3><p>Import additional records or review the property type and jurisdiction information.</p></div>}
    </section>
  );
}

export function AdminDashboardPage() {
  const [data, setData] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<Record<string, number>>("/api/v1/admin/dashboard").then(setData).catch(err => setError(errorMessage(err))); }, []);
  if (error) return <div className="page"><div className="alert error" role="alert">{error}</div></div>;
  if (!data) return <div className="loading">Loading administration...</div>;
  return <div className="page"><div className="page-heading"><div><span className="eyebrow">Platform operations</span><h1>Admin overview</h1></div></div><div className="kpis">{Object.entries(data).map(([label, value]) => <Kpi key={label} label={label.replaceAll("_", " ")} value={value} />)}</div></div>;
}

export function AdminUsersPage() {
  const [data, setData] = useState<PageResult<AdminUser>>({ items: [], total: 0, page: 1, size: 100 });
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = () => {
    setError("");
    setLoading(true);
    return api<PageResult<AdminUser>>(`/api/v1/admin/users?search=${encodeURIComponent(search)}&size=100`)
      .then(setData)
      .catch(err => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    api<PageResult<AdminUser>>("/api/v1/admin/users?size=100")
      .then(setData)
      .catch(err => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  }, []);
  async function update(user: AdminUser, changes: { is_active?: boolean; role?: Role }) {
    const params = new URLSearchParams();
    if (changes.is_active !== undefined) params.set("active", String(changes.is_active));
    if (changes.role) params.set("role", changes.role);
    try { await api(`/api/v1/admin/users/${user.id}?${params}`, { method: "PATCH" }); await load(); }
    catch (err) { setError(errorMessage(err, "Update failed")); }
  }
  return <div className="page"><div className="page-heading"><div><span className="eyebrow">Account administration</span><h1>Users</h1></div></div>{error && <div className="alert error" role="alert">{error}</div>}<div className="toolbar"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name or email" /><button onClick={load}>Search</button></div><div className="panel table-wrap">{loading ? <div className="loading">Loading users...</div> : data.items.length ? <table><thead><tr><th>Name</th><th>Role</th><th>Status</th><th>Action</th></tr></thead><tbody>{data.items.map(u => <tr key={u.id}><td><strong>{u.full_name}</strong><small>{u.email}</small></td><td>{u.role}</td><td><span className={`badge ${u.is_active ? "strong" : "limited"}`}>{u.is_active ? "Active" : "Inactive"}</span></td><td><button className="secondary" onClick={() => update(u, { is_active: !u.is_active })}>{u.is_active ? "Deactivate" : "Activate"}</button></td></tr>)}</tbody></table> : error ? null : <div className="empty"><h3>No users found</h3><p>Try a different search.</p></div>}</div></div>;
}

export function AdminPropertiesPage() {
  const [data, setData] = useState<PageResult<PropertyRecord>>({ items: [], total: 0, page: 1, size: 100 });
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = () => {
    setError("");
    setLoading(true);
    return api<PageResult<PropertyRecord>>(`/api/v1/admin/properties?search=${encodeURIComponent(search)}&size=100`)
      .then(setData)
      .catch(err => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    api<PageResult<PropertyRecord>>("/api/v1/admin/properties?size=100")
      .then(setData)
      .catch(err => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  }, []);
  return <div className="page"><div className="page-heading"><div><span className="eyebrow">Property administration</span><h1>Registered properties</h1></div></div>{error && <div className="alert error" role="alert">{error}</div>}<div className="toolbar"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name or address" /><button onClick={load}>Search</button></div><div className="panel table-wrap">{loading ? <div className="loading">Loading properties...</div> : data.items.length ? <table><thead><tr><th>Property</th><th>Location</th><th>Type</th><th>Assessment</th></tr></thead><tbody>{data.items.map(p => <tr key={p.id}><td><strong>{p.name}</strong><small>{p.parcel_id || "No parcel ID"}</small></td><td>{p.address}<small>{p.city}, {p.state}</small></td><td>{p.property_type}</td><td>{formatMoney(p.current_assessed_value, p.currency)}</td></tr>)}</tbody></table> : error ? null : <div className="empty"><h3>No properties found</h3><p>Try a different search.</p></div>}</div></div>;
}

export function DatasetImportsPage() {
  const [sourceName, setSourceName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [imports, setImports] = useState<ImportBatch[]>([]);
  const [error, setError] = useState("");
  const [importLoadError, setImportLoadError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingImports, setLoadingImports] = useState(true);
  const load = useCallback(async () => {
    setImportLoadError("");
    setLoadingImports(true);
    try {
      const data = await api<{ items: ImportBatch[] }>("/api/v1/admin/imports");
      setImports(data.items);
    } catch (loadError) {
      const message = errorMessage(loadError);
      setImportLoadError(message);
      setError(message);
    } finally {
      setLoadingImports(false);
    }
  }, []);
  useEffect(() => {
    let active = true;
    api<{ items: ImportBatch[] }>("/api/v1/admin/imports").then(data => {
      if (active) setImports(data.items);
    }).catch(loadError => {
      if (active) {
        const message = errorMessage(loadError);
        setImportLoadError(message);
        setError(message);
      }
    }).finally(() => {
      if (active) setLoadingImports(false);
    });
    return () => { active = false; };
  }, []);
  async function previewFile(event: FormEvent) {
    event.preventDefault();
    if (!file) { setError("Choose a CSV file"); return; }
    setError(""); setSuccess(""); setLoading(true);
    const form = new FormData();
    form.set("file", file);
    form.set("source_name", sourceName);
    try { setPreview(await api<ImportPreview>("/api/v1/admin/imports/preview", { method: "POST", body: form })); }
    catch (err) { setError(errorMessage(err, "Preview failed")); }
    finally { setLoading(false); }
  }
  async function confirm() {
    if (!preview) return;
    setLoading(true); setError("");
    try {
      const result = await api<{ imported_rows: number }>(`/api/v1/admin/imports/${preview.batch_id}/confirm`, { method: "POST" });
      setSuccess(`${result.imported_rows} records imported successfully.`);
      setPreview(null); await load();
    } catch (err) { setError(errorMessage(err, "Import failed")); }
    finally { setLoading(false); }
  }
  return (
    <div className="page">
      <div className="page-heading"><div><span className="eyebrow">Data management</span><h1>Property datasets</h1></div></div>
      {error && <div className="alert error" role="alert">{error}</div>} {success && <div className="alert success" role="status">{success}</div>}
      <form className="panel import-form" onSubmit={previewFile}>
        <label>Data source name<input value={sourceName} onChange={e => setSourceName(e.target.value)} required placeholder="Example: Authorized municipal open-data export" /></label>
        <label>CSV file<input type="file" accept=".csv,text/csv" onChange={e => setFile(e.target.files?.[0] || null)} required /></label>
        <button className="primary" disabled={loading}>{loading ? "Validating..." : "Validate and preview"}</button>
      </form>
      {preview && <section className="panel"><div className="panel-heading"><h2>Import preview</h2><span className="badge moderate">{preview.valid_rows} valid / {preview.failed_rows} failed</span></div><p>{preview.filename} &mdash; checksum <code>{preview.checksum.slice(0, 12)}</code></p><div className="table-wrap"><table><thead><tr><th>Row</th><th>Source ID</th><th>Address</th><th>Type</th><th>Building area</th><th>Assessed value</th></tr></thead><tbody>{preview.preview.map(r => <tr key={r.row}><td>{r.row}</td><td>{r.source_record_id || "-"}</td><td>{r.address || "-"}</td><td>{r.property_type}</td><td>{r.building_area}</td><td>{r.assessed_value}</td></tr>)}</tbody></table></div>{preview.errors.length > 0 && <div className="alert warning">{preview.errors.length} row(s) contain validation errors. Invalid rows are excluded.</div>}<div className="form-actions"><button type="button" className="secondary" onClick={() => setPreview(null)}>Cancel</button><button type="button" className="primary" onClick={confirm} disabled={!preview.valid_rows || loading}>{loading ? "Importing..." : "Confirm import"}</button></div></section>}
      <section className="panel"><div className="panel-heading"><h2>Import history</h2></div>{loadingImports ? <div className="loading">Loading import history...</div> : importLoadError ? null : imports.length ? <div className="table-wrap"><table><thead><tr><th>Source</th><th>Status</th><th>Rows</th><th>Imported</th><th>Date</th></tr></thead><tbody>{imports.map(batch => <tr key={batch.id}><td><strong>{batch.source_name}</strong><small>{batch.name}</small></td><td>{batch.status}</td><td>{batch.valid_rows} valid / {batch.failed_rows} failed</td><td>{batch.imported_rows}</td><td>{new Date(batch.created_at).toLocaleString()}</td></tr>)}</tbody></table></div> : <div className="empty"><h3>No dataset imports</h3><p>Upload a CSV after confirming the source and usage rights.</p></div>}</section>
    </div>
  );
}
