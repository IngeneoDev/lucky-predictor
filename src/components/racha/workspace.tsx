import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  ArrowRight,
  BarChart3,
  Check,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Flame,
  Globe,
  LayoutDashboard,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  UserRound,
  X,
  History,
  LoaderCircle,
} from "lucide-react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import type { Tables } from "@/integrations/supabase/types";
import { calculateStats } from "@/lib/racha/statistics";
import { searchEvents, analyzePrediction } from "@/lib/racha/ai.functions";
import { useRachaAuth } from "./auth-context";
import { GoogleMark } from "./google-mark";
type View = "dashboard" | "history" | "stats" | "explore" | "profile";
type Source = { title: string; url: string; excerpts: string[]; publish_date?: string | null | undefined };
const titles = {
  dashboard: "Tu suerte, en números.",
  history: "Tu historial.",
  stats: "El patrón detrás de la racha.",
  explore: "El próximo enfrentamiento.",
  profile: "Tu perfil.",
};
const nav = [
  { to: "/", label: "Resumen", icon: LayoutDashboard, view: "dashboard" },
  { to: "/historial", label: "Historial", icon: History, view: "history" },
  { to: "/estadisticas", label: "Estadísticas", icon: BarChart3, view: "stats" },
  { to: "/explorar", label: "Explorar con IA", icon: Sparkles, view: "explore" },
  { to: "/perfil", label: "Mi perfil", icon: UserRound, view: "profile" },
] as const;
export function Workspace({ view = "dashboard" }: { view?: View }) {
  const { user, ready } = useRachaAuth();
  const qc = useQueryClient();
  const [auth, setAuth] = useState(false),
    [newOpen, setNewOpen] = useState(false),
    [period, setPeriod] = useState("all"),
    [filter, setFilter] = useState("all"),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({
    event_name: "",
    pick: "",
    category: "Fútbol",
    played_at: "",
    outcome: "pending",
    notes: "",
    source_url: "",
  });
  const [query, setQuery] = useState(""),
    [sources, setSources] = useState<Source[]>([]),
    [analysis, setAnalysis] = useState(""),
    [analyzing, setAnalyzing] = useState(false),
    [searching, setSearching] = useState(false),
    [searchError, setSearchError] = useState("");
  const search = useServerFn(searchEvents),
    analyze = useServerFn(analyzePrediction);
  const records = useQuery({
    queryKey: ["predictions", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const all: Tables<"predictions">[] = [];
      for (let page = 0; ; page++) {
        const { data, error } = await supabase
          .from("predictions")
          .select("*")
          .order("played_at", { ascending: false })
          .order("id")
          .range(page * 500, page * 500 + 499);
        if (error) throw error;
        all.push(...data);
        if (data.length < 500) break;
      }
      return all;
    },
  });
  const profile = useQuery({
    queryKey: ["profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", user?.id ?? "")
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const [avatar, setAvatar] = useState(""),
    [displayName, setDisplayName] = useState("");
  useEffect(() => {
    setDisplayName(profile.data?.display_name ?? "");
    const url = profile.data?.avatar_url;
    if (!url) {
      setAvatar("");
      return;
    }
    if (url.startsWith("https://")) {
      setAvatar(url);
      return;
    }
    supabase.storage
      .from("avatars")
      .createSignedUrl(url, 3600)
      .then(({ data }) => setAvatar(data?.signedUrl ?? ""));
  }, [profile.data]);
  const rows = useMemo(() => {
    if (period === "all") return records.data ?? [];
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - Number(period));
    return (records.data ?? []).filter((r) => new Date(r.played_at) >= cutoff);
  }, [records.data, period]);
  const stats = calculateStats(rows);
  const shown = rows.filter((r) => filter === "all" || r.outcome === filter);
  const name = profile.data?.display_name || "Tu cuenta";
  function requireLogin(action: () => void) {
    if (!user) {
      setAuth(true);
      return;
    }
    action();
  }
  function openNew(source?: Source) {
    setMessage("");
    const date = new Date();
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    setDraft({
      event_name: source?.title ?? "",
      pick: "",
      category: "Fútbol",
      played_at: date.toISOString().slice(0, 16),
      outcome: "pending",
      notes: "",
      source_url: source?.url ?? "",
    });
    setNewOpen(true);
  }
  async function refresh() {
    await qc.invalidateQueries({ queryKey: ["predictions"] });
  }
  async function savePrediction(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase
        .from("predictions")
        .insert({
          ...draft,
          played_at: new Date(draft.played_at).toISOString(),
          user_id: user.id,
          ai_analysis: analysis || null,
          ai_sources: sources,
        });
      if (error) throw error;
      await refresh();
      setNewOpen(false);
    } catch {
      setMessage("No se pudo guardar. Revisa los campos e inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }
  async function outcome(id: string, value: string) {
    setMessage("");
    const { error } = await supabase
      .from("predictions")
      .update({ outcome: value, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) setMessage("No se pudo actualizar el resultado.");
    else await refresh();
  }
  async function remove(id: string) {
    if (!window.confirm("¿Eliminar este pronóstico de tu historial?")) return;
    const { error } = await supabase.from("predictions").delete().eq("id", id);
    if (error) setMessage("No se pudo eliminar.");
    else await refresh();
  }
  async function logout() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    setAuth(false);
  }
  async function doSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      setAuth(true);
      return;
    }
    setSearching(true);
    setSearchError("");
    setAnalysis("");
    try {
      const result = await search({ data: { query } });
      setSources(result.sources);
      setSearchError(
        result.error ??
          (result.warnings.length
            ? "La búsqueda devolvió advertencias; verifica las fechas en las fuentes."
            : ""),
      );
    } catch {
      setSearchError("No se pudo consultar la web. Conservamos tu búsqueda.");
    } finally {
      setSearching(false);
    }
  }
  async function doAnalyze(event: string, pick: string) {
    if (!user) {
      setAuth(true);
      return;
    }
    setAnalyzing(true);
    setAnalysis("");
    try {
      const result = await analyze({ data: { event, pick, sources } });
      setAnalysis(result.text);
    } catch {
      setAnalysis("No se pudo obtener el análisis. Inténtalo más tarde.");
    } finally {
      setAnalyzing(false);
    }
  }
  function exportRows() {
    const esc = (s: string) => `"${s.replaceAll('"', '""')}"`;
    const csv = [
      "Fecha,Evento,Categoría,Elección,Resultado,Notas",
      ...rows.map((r) =>
        [
          r.played_at,
          r.event_name,
          r.category,
          r.pick,
          r.outcome === "win" ? "Acierto" : r.outcome === "loss" ? "Fallo" : "Pendiente",
          r.notes ?? "",
        ]
          .map(esc)
          .join(","),
      ),
    ].join("\n");
    const url = URL.createObjectURL(
      new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "racha-historial.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setMessage("");
    const { error } = await supabase
      .from("profiles")
      .upsert(
        { user_id: user.id, display_name: displayName, updated_at: new Date().toISOString() },
        { onConflict: "user_id" },
      );
    setMessage(error ? "No se pudo actualizar el perfil." : "Perfil guardado.");
    await qc.invalidateQueries({ queryKey: ["profile"] });
    setBusy(false);
  }
  async function upload(file: File | undefined) {
    if (!file || !user) return;
    setBusy(true);
    setMessage("");
    try {
      const ext =
        file.type === "image/png"
          ? "png"
          : file.type === "image/webp"
            ? "webp"
            : file.type === "image/jpeg"
              ? "jpg"
              : null;
      if (!ext) throw new Error();
      const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("avatars").upload(path, file);
      if (error) throw error;
      const result = await supabase
        .from("profiles")
        .upsert(
          { user_id: user.id, avatar_url: path, display_name: displayName },
          { onConflict: "user_id" },
        );
      if (result.error) throw result.error;
      await qc.invalidateQueries({ queryKey: ["profile"] });
    } catch {
      setMessage("No se pudo subir la imagen. Usa JPG, PNG o WebP.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="racha-layout">
      <aside className="racha-sidebar">
        <Link to="/" className="brand">
          <span className="brand-symbol">
            <Activity size={24} />
          </span>
          racha<span className="text-primary">.</span>
        </Link>
        <div className="nav-label">TU ESPACIO</div>
        <nav>
          {nav.map((n) => (
            <Link key={n.view} to={n.to} className={`nav-item ${view === n.view ? "active" : ""}`}>
              <n.icon />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="mini-note">
            <ShieldCheck size={16} className="mb-2 text-primary" />
            Tu historial es solo tuyo.
            <br />
            Cada decisión cuenta.
          </div>
          <div className="nav-item">
            <Activity />
            Racha · v1.0
          </div>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="topbar">
          <Link to="/" className="brand mobile-brand">
            <span className="brand-symbol">
              <Activity size={20} />
            </span>
            racha<span className="text-primary">.</span>
          </Link>
          <div className="topbar-breadcrumb">
            Mi espacio <ChevronRight size={12} />
            <span className="text-foreground">{nav.find((n) => n.view === view)?.label}</span>
          </div>
          <div className="topbar-actions">
            <span className="quiet topbar-status flex items-center gap-2">
              <span className="status-dot" />
              Historial privado
            </span>
            {user ? (
              <>
                <Link to="/perfil" title={name}>
                  {avatar ? (
                    <img src={avatar} alt={name} className="avatar" />
                  ) : (
                    <UserRound size={19} />
                  )}
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  title="Cerrar sesión"
                  aria-label="Cerrar sesión"
                  onClick={logout}
                >
                  <LogOut />
                </Button>
              </>
            ) : (
              <Button variant="outline" size="sm" onClick={() => setAuth(true)} disabled={!ready}>
                Entrar <ArrowRight />
              </Button>
            )}
          </div>
        </header>
        <main className="workspace">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                {view === "explore"
                  ? "INTELIGENCIA + EVIDENCIA"
                  : "MENOS INTUICIÓN. MÁS PERSPECTIVA."}
              </div>
              <h1>{titles[view]}</h1>
              <p className="subtitle">
                {view === "dashboard"
                  ? "Cada acierto, cada fallo. Una mirada honesta a tus decisiones."
                  : view === "history"
                    ? "Todas tus decisiones, ordenadas por fecha."
                    : view === "stats"
                      ? "Resultados reales. Sin promesas de suerte."
                      : view === "explore"
                        ? "Encuentra partidos, contrasta fuentes y toma perspectiva."
                        : "Un nombre y una imagen que te representen."}
              </p>
            </div>
            {view !== "explore" && view !== "profile" && (
              <select
                aria-label="Periodo de estadísticas"
                className="period-select"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              >
                <option value="all">Todo el historial</option>
                <option value="30">Últimos 30 días</option>
                <option value="7">Últimos 7 días</option>
              </select>
            )}
          </div>
          {message && (
            <p className="subtitle mb-4" role="status">
              {message}
            </p>
          )}
          {records.error && (
            <p className="error-note mb-4">
              No se pudo cargar tu historial.{" "}
              <Button variant="link" onClick={() => records.refetch()}>
                Reintentar
              </Button>
            </p>
          )}
          {(view === "dashboard" || view === "stats") && (
            <>
              <section className="metrics">
                <Metric
                  label="Pronósticos registrados"
                  value={stats.total}
                  foot={`${stats.pending} pendientes de resultado`}
                  icon={<Target />}
                />
                <Metric
                  label="Aciertos"
                  value={stats.wins}
                  foot="Decisiones que salieron a tu favor"
                  type="success"
                  icon={<ArrowUpRight />}
                />
                <Metric
                  label="Fallos"
                  value={stats.losses}
                  foot="También son parte del camino"
                  type="failure"
                  icon={<ArrowDownRight />}
                />
                <Metric
                  label="Tasa de acierto"
                  value={stats.settled.length ? `${stats.rate}%` : "—"}
                  foot={`${stats.settled.length} pronósticos resueltos`}
                  type="highlight"
                  icon={<TrendingUp />}
                />
              </section>
              <div className="analytics-grid">
                <section className="chart-panel">
                  <div className="section-head">
                    <h2 className="section-title">Evolución de tus aciertos</h2>
                    <span className="quiet flex items-center gap-2">
                      <span className="status-dot" />
                      Precisión acumulada
                    </span>
                  </div>
                  <p className="quiet">Cada punto es un pronóstico resuelto</p>
                  <Evolution points={stats.evolution} />
                </section>
                <section className="patterns">
                  <h2 className="section-title">
                    <Flame className="text-primary" />
                    El pulso de tu racha
                  </h2>
                  <div className="pattern-row">
                    <span>Racha actual</span>
                    <strong
                      className={
                        stats.currentOutcome === "win"
                          ? "text-success"
                          : stats.currentOutcome === "loss"
                            ? "text-destructive"
                            : ""
                      }
                    >
                      {stats.current
                        ? `${stats.current} ${stats.currentOutcome === "win" ? "aciertos" : "fallos"}`
                        : "—"}
                    </strong>
                  </div>
                  <div className="pattern-row">
                    <span>Mejor racha de aciertos</span>
                    <strong>{stats.best || "—"}</strong>
                  </div>
                  <div className="pattern-row">
                    <span>Fallos por cada acierto</span>
                    <strong>{stats.failuresPerWin?.toFixed(1) ?? "—"}</strong>
                  </div>
                  <div className="pattern-row">
                    <span>Fallos antes de acertar · media</span>
                    <strong>{stats.averageGap?.toFixed(1) ?? "—"}</strong>
                  </div>
                  <p className="quiet mt-4">ÚLTIMOS RESULTADOS</p>
                  <div className="sequence">
                    {stats.settled.length ? (
                      stats.settled.slice(-12).map((r, i) => (
                        <span
                          key={i}
                          className={r.outcome}
                          title={r.outcome === "win" ? "Acierto" : "Fallo"}
                        >
                          {r.outcome === "win" ? "A" : "F"}
                        </span>
                      ))
                    ) : (
                      <span className="quiet">—</span>
                    )}
                  </div>
                </section>
              </div>
              {view === "stats" && (
                <section className="mb-8 border-y border-border py-6">
                  <h2 className="section-title">Incertidumbre de tu precisión</h2>
                  <p className="subtitle mt-3">
                    {stats.confidence
                      ? `Intervalo de Wilson al 95%: ${stats.confidence[0]}% – ${stats.confidence[1]}%. Basado en ${stats.settled.length} resultados.`
                      : "Necesitas resultados resueltos para estimar un intervalo."}{" "}
                    Una muestra pequeña tiene mayor incertidumbre. Esto describe tu historial, no la
                    probabilidad de ganar el próximo evento.
                  </p>
                </section>
              )}
              <section className="insight-band">
                <div className="insight-icon">
                  <Sparkles size={20} />
                </div>
                <div className="insight-copy">
                  <h3>Tu intuición, con una segunda opinión.</h3>
                  <p>
                    Consulta enfrentamientos y contrasta tus decisiones con datos y fuentes
                    actuales.
                  </p>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link to="/explorar">
                    Explorar con IA <ArrowRight />
                  </Link>
                </Button>
              </section>
            </>
          )}
          {(view === "dashboard" || view === "history") && (
            <section>
              <div className="section-head">
                <h2 className="section-title">
                  {view === "dashboard" ? "Tu actividad reciente" : "Todos los pronósticos"}{" "}
                  <span className="quiet">{rows.length}</span>
                </h2>
                <div className="flex gap-2">
                  {view === "history" && (
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label="Exportar historial"
                      title="Exportar historial"
                      onClick={exportRows}
                    >
                      <Download />
                    </Button>
                  )}
                  <Button size="sm" onClick={() => requireLogin(() => openNew())}>
                    <Plus />
                    Nuevo pronóstico
                  </Button>
                </div>
              </div>
              <div className="history-toolbar">
                <div className="filter-tabs">
                  {[
                    { v: "all", l: "Todos" },
                    { v: "win", l: "Aciertos" },
                    { v: "loss", l: "Fallos" },
                    { v: "pending", l: "Pendientes" },
                  ].map((f) => (
                    <Button
                      key={f.v}
                      size="sm"
                      variant={filter === f.v ? "secondary" : "ghost"}
                      onClick={() => setFilter(f.v)}
                    >
                      {f.l}
                    </Button>
                  ))}
                </div>
                {view === "dashboard" && (
                  <Link to="/historial" className="quiet flex items-center gap-1">
                    Ver historial completo <ArrowRight size={12} />
                  </Link>
                )}
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ENFRENTAMIENTO / DECISIÓN</th>
                    <th>TU ELECCIÓN</th>
                    <th>FECHA</th>
                    <th>RESULTADO</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {shown.slice(0, view === "dashboard" ? 5 : shown.length).map((r) => (
                    <tr key={r.id}>
                      <td>
                        <div className="event-cell">
                          <span className="event-icon">
                            <Target />
                          </span>
                          <div>
                            <div className="event-name">{r.event_name}</div>
                            <div className="quiet">
                              {r.category}{" "}
                              <span className="md:hidden">
                                ·{" "}
                                {new Date(r.played_at).toLocaleDateString("es", {
                                  day: "numeric",
                                  month: "short",
                                })}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>{r.pick}</td>
                      <td className="text-muted-foreground">
                        {new Date(r.played_at).toLocaleDateString("es", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td>
                        <select
                          aria-label={`Resultado de ${r.event_name}`}
                          className={`badge ${r.outcome}`}
                          value={r.outcome}
                          onChange={(e) => outcome(r.id, e.target.value)}
                        >
                          <option value="pending">Pendiente</option>
                          <option value="win">Acierto</option>
                          <option value="loss">Fallo</option>
                        </select>
                      </td>
                      <td>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Eliminar pronóstico"
                          aria-label={`Eliminar ${r.event_name}`}
                          onClick={() => remove(r.id)}
                        >
                          <Trash2 className="text-muted-foreground" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!shown.length && (
                <div className="empty-history">
                  <Target />
                  <p>
                    {records.isFetching
                      ? "Cargando tu historial…"
                      : !user
                        ? "Tu primera decisión empieza aquí."
                        : "Todavía no hay pronósticos en este periodo."}
                  </p>
                  <p className="quiet mt-2">
                    {!user
                      ? "Entra para guardar tus pronósticos y descubrir tu racha."
                      : "Registra un pronóstico y añade su resultado cuando lo conozcas."}
                  </p>
                  <Button
                    variant="link"
                    size="sm"
                    className="mt-3"
                    onClick={() => requireLogin(() => openNew())}
                  >
                    Registrar mi primer pronóstico <ArrowRight />
                  </Button>
                </div>
              )}
            </section>
          )}
          {view === "explore" && (
            <>
              <form onSubmit={doSearch} className="search-row">
                <input
                  className="search-input"
                  required
                  minLength={3}
                  maxLength={200}
                  aria-label="Buscar enfrentamientos"
                  placeholder="Equipo, liga o enfrentamiento…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <Button disabled={searching} type="submit">
                  {searching ? <LoaderCircle className="animate-spin" /> : <Search />}
                  {searching ? "Consultando fuentes…" : "Buscar en la web"}
                </Button>
              </form>
              {searchError && (
                <p role="alert" className="error-note mb-4">
                  {searchError}
                </p>
              )}
              <div className="source-list">
                {sources.map((s, i) => (
                  <article key={s.url} className="source-item">
                    <span className="eyebrow">
                      FUENTE {i + 1} · {new URL(s.url).hostname}
                    </span>
                    <h3>{s.title}</h3>
                    <p>{s.excerpts.join(" ").slice(0, 550)}</p>
                    <div className="source-actions">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => requireLogin(() => openNew(s))}
                      >
                        <Plus />
                        Registrar
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={analyzing}
                        onClick={() => doAnalyze(s.title, "")}
                      >
                        <Sparkles />
                        Analizar
                      </Button>
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noreferrer"
                        className="quiet flex items-center gap-1"
                      >
                        Consultar fuente <ExternalLink size={12} />
                      </a>
                    </div>
                  </article>
                ))}
              </div>
              {!sources.length && !searching && (
                <section className="border-y border-border py-12 text-center">
                  <Globe className="mx-auto mb-4 text-primary" size={30} />
                  <h2 className="section-title justify-center">
                    ¿Qué enfrentamiento tienes en mente?
                  </h2>
                  <p className="subtitle mt-3">
                    Fechas y contexto, directamente de fuentes en la web.
                  </p>
                </section>
              )}
              {analyzing && (
                <p className="subtitle mt-6 flex items-center gap-2">
                  <LoaderCircle className="animate-spin" size={16} />
                  Analizando evidencia e historial…
                </p>
              )}
              {analysis && (
                <section className="mt-8 border-t border-border pt-6">
                  <h2 className="section-title mb-4">
                    <Sparkles className="text-primary" />
                    Una segunda perspectiva
                  </h2>
                  <p className="analysis-text">{analysis}</p>
                </section>
              )}
            </>
          )}
          {view === "profile" &&
            (user ? (
              <form className="form-grid profile-form" onSubmit={saveProfile}>
                <div className="flex items-center gap-5">
                  {avatar ? (
                    <img className="profile-avatar" alt="Tu avatar" src={avatar} />
                  ) : (
                    <div className="profile-avatar grid place-items-center">
                      <UserRound size={35} />
                    </div>
                  )}
                  <label className="field">
                    Cambiar avatar
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={busy}
                      onChange={(e) => upload(e.target.files?.[0])}
                    />
                  </label>
                </div>
                <label className="field">
                  Nombre visible
                  <input
                    value={displayName}
                    maxLength={80}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                  />
                </label>
                <label className="field">
                  Correo
                  <input value={user.email ?? ""} disabled />
                </label>
                <div>
                  <Button disabled={busy} type="submit">
                    {busy ? <LoaderCircle className="animate-spin" /> : <Check />}Guardar perfil
                  </Button>
                </div>
              </form>
            ) : (
              <section className="border-y border-border py-10">
                <p className="subtitle mb-4">
                  Entra en tu cuenta para personalizar tu nombre y avatar.
                </p>
                <Button onClick={() => setAuth(true)}>
                  Entrar a mi cuenta <ArrowRight />
                </Button>
              </section>
            ))}
          <footer className="footer-note">
            <span className="flex items-center gap-2">
              <ShieldCheck size={12} />
              Tu historial es privado y está guardado de forma segura.
            </span>
            <span>
              Las rachas pasadas no garantizan resultados futuros. Juega con responsabilidad.
            </span>
          </footer>
        </main>
      </div>
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="dialog-limit">
          <DialogTitle>Nuevo pronóstico</DialogTitle>
          <DialogDescription>Tu decisión, antes de conocer el resultado.</DialogDescription>
          <form onSubmit={savePrediction} className="form-grid">
            <label className="field">
              Enfrentamiento o decisión
              <input
                required
                maxLength={300}
                placeholder="Real Madrid vs. Barcelona"
                value={draft.event_name}
                onChange={(e) => setDraft({ ...draft, event_name: e.target.value })}
              />
            </label>
            <div className="form-two">
              <label className="field">
                Tu elección
                <input
                  required
                  maxLength={200}
                  placeholder="Gana Real Madrid"
                  value={draft.pick}
                  onChange={(e) => setDraft({ ...draft, pick: e.target.value })}
                />
              </label>
              <label className="field">
                Categoría
                <select
                  value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                >
                  {[
                    "Fútbol",
                    "Baloncesto",
                    "Tenis",
                    "Otro deporte",
                    "Apuesta",
                    "Decisión personal",
                  ].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="form-two">
              <label className="field">
                Fecha del jugado
                <input
                  type="datetime-local"
                  required
                  value={draft.played_at}
                  onChange={(e) => setDraft({ ...draft, played_at: e.target.value })}
                />
              </label>
              <label className="field">
                Resultado
                <select
                  value={draft.outcome}
                  onChange={(e) => setDraft({ ...draft, outcome: e.target.value })}
                >
                  <option value="pending">Pendiente</option>
                  <option value="win">Acierto</option>
                  <option value="loss">Fallo</option>
                </select>
              </label>
            </div>
            <label className="field">
              Notas
              <textarea
                maxLength={2000}
                placeholder="¿Por qué tomaste esta decisión?"
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              />
            </label>
            <Button
              type="button"
              variant="outline"
              disabled={analyzing || draft.event_name.length < 3}
              onClick={() => doAnalyze(draft.event_name, draft.pick)}
            >
              <Sparkles />
              {analyzing ? "Analizando…" : "Pedir una segunda opinión a la IA"}
            </Button>
            {analysis && <p className="analysis-text">{analysis}</p>}
            {message && (
              <p role="alert" className="error-note">
                {message}
              </p>
            )}
            <Button disabled={busy} type="submit">
              {busy ? <LoaderCircle className="animate-spin" /> : <Plus />}Guardar pronóstico
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <AuthDialog open={auth} onOpenChange={setAuth} />
    </div>
  );
}
function Metric({
  label,
  value,
  foot,
  type = "",
  icon,
}: {
  label: string;
  value: string | number;
  foot: string;
  type?: string;
  icon: React.ReactNode;
}) {
  return (
    <article className={`metric ${type}`}>
      <div className="metric-label">
        {label}
        {icon}
      </div>
      <div className="metric-value">{value}</div>
      <p className="metric-foot">{foot}</p>
    </article>
  );
}
function Evolution({ points }: { points: { index: number; rate: number; date: string }[] }) {
  const coords = points
    .map(
      (p, i) =>
        `${45 + (points.length > 1 ? i / (points.length - 1) : 0.5) * 515},${180 - p.rate * 1.5}`,
    )
    .join(" ");
  return (
    <div className="chart">
      <svg viewBox="0 0 580 220" role="img" aria-label="Evolución de la tasa de acierto">
        <title>Precisión acumulada por pronóstico resuelto</title>
        {[0, 25, 50, 75, 100].map((p) => (
          <g key={p}>
            <line className="chart-grid" x1="45" x2="560" y1={180 - p * 1.5} y2={180 - p * 1.5} />
            <text className="chart-label" x="3" y={184 - p * 1.5}>
              {p}%
            </text>
          </g>
        ))}
        {points.length > 0 && (
          <>
            <polygon className="chart-area" points={`45,180 ${coords} 560,180`} />
            <polyline className="chart-line" points={coords} />
            {points.map((p, i) => (
              <circle
                key={i}
                cx={45 + (points.length > 1 ? i / (points.length - 1) : 0.5) * 515}
                cy={180 - p.rate * 1.5}
                r="3"
                className="fill-primary"
              >
                <title>
                  {p.index}: {p.rate}%
                </title>
              </circle>
            ))}
            <text className="chart-label" x="45" y="211">
              Primer resultado
            </text>
            <text className="chart-label" x="480" y="211">
              Más reciente
            </text>
          </>
        )}
      </svg>
      {!points.length && (
        <div className="empty-chart">
          <TrendingUp />
          <span>Tu evolución comienza con el primer resultado</span>
          <span className="quiet">Sin datos inventados. Solo tus decisiones.</span>
        </div>
      )}
    </div>
  );
}
function AuthDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [mode, setMode] = useState("login"),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const { user } = useRachaAuth();
  useEffect(() => {
    if (user) onOpenChange(false);
  }, [user, onOpenChange]);
  async function social(provider: "google" | "lovable") {
    setError("");
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: window.location.origin,
      });
      if (result.error) setError("No se pudo iniciar sesión. Inténtalo otra vez.");
    } catch {
      setError("No se pudo iniciar sesión.");
    } finally {
      setBusy(false);
    }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) setError("Revisa tu correo y confirma tu cuenta para entrar.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        onOpenChange(false);
      }
    } catch {
      setError("No se pudo acceder. Revisa tus datos y la confirmación de tu correo.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="dialog-limit">
        <DialogTitle>{mode === "signup" ? "Empieza tu Racha" : "Vuelve a tu Racha"}</DialogTitle>
        <DialogDescription>Tu historial, tus decisiones, tu espacio privado.</DialogDescription>
        <div className="form-grid">
          <Button
            className="provider-button google-button"
            variant="outline"
            disabled={busy}
            onClick={() => social("google")}
          >
            <GoogleMark />
            Continuar con Google
          </Button>
          <Button
            className="provider-button"
            variant="outline"
            disabled={busy}
            onClick={() => social("lovable")}
          >
            <LovableMark />
            Continuar con Lovable
          </Button>
          <div className="quiet text-center">o con tu correo</div>
          <form className="form-grid" onSubmit={submit}>
            <label className="field">
              Correo electrónico
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="field">
              Contraseña
              <input
                type="password"
                required
                minLength={8}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {error && (
              <p role="status" className="subtitle">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy}>
              {busy ? "Un momento…" : mode === "signup" ? "Crear cuenta" : "Entrar"}
              <ArrowRight />
            </Button>
          </form>
          <Button
            variant="link"
            onClick={() => {
              setMode(mode === "login" ? "signup" : "login");
              setError("");
            }}
          >
            {mode === "login" ? "¿Primera vez? Crea tu cuenta" : "Ya tengo una cuenta"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
