import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowDownToLine, ArrowLeft, Box, Check, FolderOpen, ImagePlus, LoaderCircle, LogOut, Plus, Upload, X } from 'lucide-react';
import SceneViewport from './ThreeStage';
import { api, ApiError, projectResultUrl, tokenStore } from './lib/api';
import type { ApiProject, Job, User } from './lib/api';

type Project = { id: string; title: string; createdAt: string; images: number; status: string; resultUrl?: string };
type ImageItem = { file: File; url: string; name: string };
const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
const toProject = (p: ApiProject): Project => ({ id: String(p.id), title: String(p.name ?? p.title ?? `Project ${p.id}`), createdAt: String(p.created_at ?? p.createdAt ?? ''), images: Number(p.image_count ?? p.photo_count ?? p.images ?? 0), status: String(p.status ?? 'Draft'), resultUrl: projectResultUrl(p) });
const isReady = (status: string) => ['ready', 'completed', 'succeeded', 'success'].includes(status.toLowerCase());

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authBusy, setAuthBusy] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [page, setPage] = useState<'workspace' | 'capture' | 'result'>('workspace');
  const [active, setActive] = useState<Project | null>(null);
  const [title, setTitle] = useState('');
  const [images, setImages] = useState<ImageItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [jobStatus, setJobStatus] = useState('');
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [loading, setLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const imageUrls = useRef(new Set<string>());
  const pollRef = useRef<number | undefined>(undefined);

  const refreshProjects = useCallback(async () => {
    const data = await api.projects();
    setProjects((Array.isArray(data) ? data : (data as unknown as { projects?: ApiProject[] }).projects ?? []).map(toProject));
  }, []);
  const notify = useCallback((message: string) => { setToast(message); window.setTimeout(() => setToast(''), 3500); }, []);

  useEffect(() => {
    if (!tokenStore.access) return;
    setLoading(true);
    api.me().then(async current => { setUser(current); await refreshProjects(); }).catch(err => {
      if (err instanceof ApiError && err.status === 401) tokenStore.clear();
      setError(err instanceof Error ? err.message : 'Could not validate your session.');
    }).finally(() => setLoading(false));
  }, [refreshProjects]);

  useEffect(() => () => { imageUrls.current.forEach(URL.revokeObjectURL); window.clearInterval(pollRef.current); }, []);
  useEffect(() => {
    if (page !== 'result' || !active || !isReady(active.status)) { setPreviewError(''); return; }
    let cancelled = false;
    let objectUrl: string | null = null;
    setPreviewUrl(null); setPreviewError('');
    api.downloadResult(active.id).then(response => response.blob()).then(blob => {
      if (cancelled) return;
      objectUrl = URL.createObjectURL(blob); setPreviewUrl(objectUrl);
    }).catch(err => { if (!cancelled) setPreviewError(err instanceof Error ? err.message : 'The scan preview could not be downloaded.'); });
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [page, active?.id, active?.status]);

  const acceptAuth = async (auth: { access_token: string; refresh_token: string; user: User }) => {
    tokenStore.save(auth.access_token, auth.refresh_token); setUser(auth.user); setError(''); await refreshProjects();
  };
  const authSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setAuthBusy(true); setError('');
    const form = new FormData(e.currentTarget);
    try {
      const email = String(form.get('email')), password = String(form.get('password'));
      const auth = authMode === 'register' ? await api.register({ name: String(form.get('name')), email, password }) : await api.login({ email, password });
      await acceptAuth(auth);
    } catch (err) { setError(err instanceof Error ? err.message : 'Authentication failed.'); }
    finally { setAuthBusy(false); }
  };
  const logout = () => { tokenStore.clear(); setUser(null); setProjects([]); setPage('workspace'); setActive(null); setError(''); };
  const openCapture = () => { imageUrls.current.forEach(URL.revokeObjectURL); imageUrls.current.clear(); setImages([]); setTitle(''); setError(''); setPage('capture'); };
  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const incoming = Array.from(list);
    const allowed = incoming.filter(f => ['image/jpeg', 'image/png', 'image/webp'].includes(f.type));
    const tooLarge = allowed.filter(f => f.size > MAX_PHOTO_BYTES);
    const accepted = allowed.filter(f => f.size <= MAX_PHOTO_BYTES).slice(0, Math.max(0, 30 - images.length));
    if (!accepted.length) { setError(tooLarge.length ? 'Each image must be 20 MiB or smaller.' : 'Choose JPG, PNG, or WEBP image files. Up to 30 photos are supported.'); return; }
    if (tooLarge.length || accepted.length < allowed.length) setError(`${tooLarge.length ? `${tooLarge.length} file(s) exceeded 20 MiB. ` : ''}${accepted.length < allowed.length ? 'Only the first 30 photos can be uploaded.' : ''}`);
    else setError('');
    setImages(prev => [...prev, ...accepted.map(file => { const url = URL.createObjectURL(file); imageUrls.current.add(url); return { file, url, name: file.name }; })]);
  };
  const removeImage = (i: number) => { const item = images[i]; if (item) { URL.revokeObjectURL(item.url); imageUrls.current.delete(item.url); } setImages(prev => prev.filter((_, n) => n !== i)); };
  const saveBlob = (blob: Blob, filename: string) => { const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = filename; a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); };
  const downloadBoard = async () => { try { const response = await api.downloadCalibrationBoard(); saveBlob(await response.blob(), 'ghost-canvas-aruco-board.pdf'); notify('Calibration board downloaded. Print at 100% scale.'); } catch (err) { setError(err instanceof Error ? err.message : 'Calibration board download failed.'); } };
  const beginReconstruction = async () => {
    if (!title.trim() || images.length < 2) { setError('Enter a project name and choose at least two calibrated photos.'); return; }
    setBusy(true); setError(''); setProgress(0); setJobStatus('Creating project…');
    try {
      const created = toProject(await api.createProject(title.trim())); setActive(created); setJobStatus('Uploading photos…');
      await api.uploadPhotos(created.id, images.map(image => image.file));
      const { job_id } = await api.reconstruct(created.id); setJobStatus('Queued'); let finished = false;
      const poll = async () => {
        try {
          const job: Job = await api.job(job_id); const pct = Number(job.progress ?? 0);
          setProgress(Math.max(0, Math.min(100, pct <= 1 ? pct * 100 : pct))); setJobStatus(job.status);
          if (job.error || ['failed', 'error', 'cancelled'].includes(job.status.toLowerCase())) { window.clearInterval(pollRef.current); finished = true; setBusy(false); setError(job.error || 'Reconstruction failed.'); return; }
          if (isReady(job.status)) { window.clearInterval(pollRef.current); finished = true; setBusy(false); setProgress(100); const done = { ...created, status: job.status, images: images.length }; setActive(done); await refreshProjects(); setPage('result'); }
        } catch (err) { window.clearInterval(pollRef.current); finished = true; setBusy(false); setError(err instanceof Error ? err.message : 'Could not check reconstruction status.'); }
      };
      await poll(); if (!finished) pollRef.current = window.setInterval(poll, 2000);
    } catch (err) { setBusy(false); setError(err instanceof Error ? err.message : 'Could not start reconstruction.'); }
  };
  const downloadResult = async () => {
    if (!active) return;
    try { const response = await api.downloadResult(active.id); saveBlob(await response.blob(), `ghost-canvas-${active.id}.glb`); }
    catch (err) { setError(err instanceof Error ? err.message : 'Download failed.'); }
  };

  if (!user) return <main className="auth-screen"><section className="auth-card"><div className="auth-brand"><span className="brand-glyph"><Box size={19}/></span><div><b>GHOST CANVAS</b><small>RECONSTRUCTION STUDIO</small></div></div><h1>{loading ? 'Checking your session' : authMode === 'login' ? 'Welcome back' : 'Create your account'}</h1><p>Sign in to manage projects and reconstruct your photo sets.</p>{error && <div className="error-banner" role="alert">{error}</div>}{loading ? <LoaderCircle className="spin"/> : <form onSubmit={authSubmit} className="auth-form">{authMode === 'register' && <label>Name<input name="name" autoComplete="name" required/></label>}<label>Email<input name="email" type="email" autoComplete="email" required/></label><label>Password<input name="password" type="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} required minLength={8}/></label><button className="button-primary" disabled={authBusy}>{authBusy && <LoaderCircle className="spin" size={15}/>} {authMode === 'login' ? 'Sign in' : 'Create account'}</button></form>}<button className="auth-switch" onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setError(''); }}>{authMode === 'login' ? 'Need an account? Register' : 'Already registered? Sign in'}</button><small className="auth-foot">Connects to the configured reconstruction server. No demo account is provided.</small></section></main>;

  return <div className="app-shell"><aside className="sidebar"><div className="brand"><span className="brand-glyph"><Box size={17}/></span><span><b>GHOST CANVAS</b><small>RECONSTRUCTION STUDIO</small></span></div><div className="side-section"><small>WORKSPACE</small><button className="side-link" onClick={() => setPage('workspace')}><FolderOpen size={15}/> Projects <span className="side-count">{projects.length}</span></button><button className="side-link" onClick={openCapture}><ImagePlus size={15}/> New project</button></div><div className="side-section recent-list"><small>PROJECTS</small>{projects.map(p => <button key={p.id} className="side-link" onClick={() => { setActive(p); setPage('result'); }}><span className="project-dot"/><span className="truncate">{p.title}</span></button>)}</div><div className="side-bottom"><div className="profile"><span className="profile-avatar">{user.name.split(/\s+/).map(n => n[0]).slice(0, 2).join('').toUpperCase()}</span><span><b>{user.name}</b><small>{user.email}</small></span></div><button className="side-link" onClick={logout}><LogOut size={15}/> Sign out</button></div></aside><main className="main-area"><header className="topbar"><div className="breadcrumbs"><span>Workspace</span><span>/</span><b>{page === 'workspace' ? 'Projects' : page === 'capture' ? 'New project' : active?.title}</b></div><span className="server-indicator"><i/> Connected session</span></header>{error && <div className="error-banner inline-error" role="alert">{error}<button onClick={() => setError('')}><X size={14}/></button></div>}
    {page === 'workspace' && <section className="workspace-page"><div className="page-heading"><div><div className="eyebrow">YOUR WORKSPACE</div><h1>Projects</h1><p>Projects stored on your reconstruction server.</p></div><button className="button-primary" onClick={openCapture}><Plus size={16}/> New project</button></div><div className="section-head"><div><h2>Projects</h2><span>{projects.length} projects</span></div><button className="text-button" onClick={() => { setLoading(true); refreshProjects().catch(e => setError(e.message)).finally(() => setLoading(false)); }}>Refresh list</button></div>{loading ? <div className="server-empty"><LoaderCircle className="spin"/> Loading projects…</div> : projects.length ? <div className="project-grid">{projects.map(p => <button key={p.id} className="project-card" onClick={() => { setActive(p); setPage('result'); }}><div className="project-thumb"><Box size={34}/><span className="thumb-type">SERVER PROJECT</span></div><div className="project-meta"><div><b>{p.title}</b><small>{p.images} photos {p.createdAt && `· ${p.createdAt}`}</small></div><span className={`status ${isReady(p.status) ? 'ready' : ''}`}><i/>{p.status}</span></div></button>)}</div> : <div className="server-empty"><FolderOpen size={25}/><b>No projects yet</b><span>Create a project, upload photos, and start a reconstruction.</span></div>}</section>}
    {page === 'capture' && <section className="capture-page"><div className="page-heading compact"><div><button className="back-link" onClick={() => setPage('workspace')}><ArrowLeft size={14}/> Projects</button><h1>New reconstruction</h1><p>Upload calibrated views; the server runs classical multi-view reconstruction.</p></div></div><div className="capture-layout"><div className="capture-main panel"><label className="field-label">PROJECT NAME</label><input className="title-input" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Ceramic vessel"/><div className="dropzone" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); addFiles(e.dataTransfer.files); }} onClick={() => fileRef.current?.click()} role="button" tabIndex={0}><input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={e => addFiles(e.target.files)}/><Upload size={22}/><b>Drop photos here or browse files</b><small>JPG, PNG, WEBP · maximum 20 MiB each · up to 30 photos</small></div><div className="upload-toolbar"><b>Selected photos</b><span>{images.length}</span><button className="button-quiet" onClick={() => fileRef.current?.click()}><Plus size={14}/> Add photos</button></div>{images.length ? <div className="image-grid">{images.map((image, i) => <div className="image-tile" key={`${image.name}-${i}`}><img src={image.url} alt={image.name}/><button onClick={() => removeImage(i)} aria-label={`Remove ${image.name}`}><X size={13}/></button></div>)}</div> : <div className="empty-images">No photos selected.</div>}{busy && <div className="progress-block"><div><span>{jobStatus || 'Starting reconstruction'}</span><b>{Math.round(progress)}%</b></div><div className="progress-track"><i style={{ width: `${progress}%` }}/></div><small>Job status is checked with the server every two seconds.</small></div>}<div className="capture-actions"><button className="button-quiet" onClick={() => setPage('workspace')} disabled={busy}>Cancel</button><button className="button-primary" onClick={beginReconstruction} disabled={busy || images.length < 2}>{busy ? <><LoaderCircle className="spin" size={15}/> Working…</> : <>Upload &amp; reconstruct <Plus size={15}/></>}</button></div></div><aside className="capture-aside"><div className="panel tips-panel"><b>Calibration &amp; capture requirements</b><p>Download and print the 4×4 ArUco target at 100% scale. Its 40 mm markers and 190 mm outer square provide camera scale.</p><button className="button-quiet" onClick={downloadBoard}><ArrowDownToLine size={14}/> Download ArUco board PDF</button><p>Keep the board visible in every photo, show at least two clear markers per view, and rotate the object around the same board. Four or more views are recommended.</p><p>Center the object against a plain background and keep it within the board-sized workspace. The first version uses classical silhouette carving; reflective, transparent, occluded, or irregular scenes may fail and show diagnostics.</p></div></aside></div></section>}
    {page === 'result' && active && <section className="workspace-page"><button className="back-link" onClick={() => setPage('workspace')}><ArrowLeft size={14}/> Projects</button><div className="page-heading"><div><div className="eyebrow">SERVER PROJECT</div><h1>{active.title}</h1><p>{active.images} source photos · {active.status}</p></div>{isReady(active.status) && <button className="button-primary" onClick={downloadResult}><ArrowDownToLine size={16}/> Download scan GLB</button>}</div>{isReady(active.status) ? <><div className="scan-preview-panel">{previewUrl ? <SceneViewport modelUrl={previewUrl} playing preset="Turntable" duration={4} onToast={notify}/> : <div className="server-empty"><LoaderCircle className="spin"/> {previewError || 'Loading reconstructed GLB…'}</div>}</div><p className="scan-note">Animated GLB export applies a simple turntable/bounce clip to the reconstructed mesh. This is a classical visual-hull result, not an AI-generated or photorealistic model.</p></> : <div className="result-panel"><Check size={24}/><h2>Project details</h2><p>Current project status: {active.status}.</p><small>Completed projects will show the authenticated scan preview here.</small></div>}</section>}
    </main>{toast && <div className="toast"><Check size={14}/>{toast}</div>}</div>;
}
