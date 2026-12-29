import React, { useState, useEffect } from 'react';
import { livePageContent, setPageContent } from '../lib/db';
import { useAuth } from '../contexts/AuthContext';
import { writeLog } from '../lib/writeLog';
import { Link, Navigate } from 'react-router-dom';
import { ROLE_HIERARCHY, ADMIN_LEVEL } from '../constants';
import { DEFAULT_CADET_INFO, DEFAULT_PHOTOS } from '../data/defaultPageContent';
import {
  FileText, Save, ChevronDown, CheckCircle2, Loader2, Info,
  Eye, EyeOff, LayoutDashboard, Plus, Trash2, X, UploadCloud, ImageIcon,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ScrambleText from '../components/ScrambleText';
import AdminPageHeader from '../components/AdminPageHeader';
import { usePerms } from '../lib/usePerms';
import { AdminPageSkeleton } from '../components/Skeleton';
import { useToastTimer } from '../hooks/useToastTimer';

const TABS = [
  { id: 'cadet-info',     label: 'General Info' },
  { id: 'photos',         label: 'Photo Gallery' },
];

const linesToArray = (text) => (text || '').split('\n').map(s => s.trim()).filter(Boolean);

const inputClass = "w-full bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/10 p-3 rounded-xl outline-none focus:border-yellow-500 text-sm font-bold text-slate-900 dark:text-white";
const labelClass = "text-[10px] font-black uppercase text-slate-400 dark:text-slate-500 ml-1 block mb-1";

const AdminContent = ({ hideHeader = false }) => {
  const { user, userData, role, loading: authLoading } = useAuth();
  const { can, loading: permsLoading } = usePerms(); // role permissions (/admin/roles)
  const isAuthorized = can('edit_website');

  const [activeTab, setActiveTab] = useState('cadet-info');
  const [dataLoading, setDataLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(null);
  const toastTimer = useToastTimer();

  const [photosForm, setPhotosForm] = useState(DEFAULT_PHOTOS);
  const [cadetInfoForm, setCadetInfoForm] = useState(DEFAULT_CADET_INFO);


  useEffect(() => {
    if (!isAuthorized) return;
    const unsubs = [
      livePageContent('photos', (value) => {
        if (value) setPhotosForm({ ...DEFAULT_PHOTOS, ...value });
      }),
      livePageContent('cadet-info', (value) => {
        if (value) setCadetInfoForm({ ...DEFAULT_CADET_INFO, ...value });
        setDataLoading(false);
      }),
    ];
    return () => unsubs.forEach(u => u());
  }, [isAuthorized]);

  const showStatus = (msg) => {
    setStatus(msg);
    toastTimer.start(() => setStatus(null), 3000);
  };

  const saveTab = async (id, data) => {
    setSaving(true);
    try {
      await setPageContent(id, data, { merge: false });
      showStatus("Saved and live on the site now");
      writeLog({
        type: 'content', action: 'update',
        description: `Updated page content: ${id}`,
        userId: user?.uid || '', userFullName: userData?.fullName || '',
        userRole: role || '', targetId: id,
      });
    } catch (err) {
      console.error("Save failed:", err);
      showStatus("Save Failed");
    } finally {
      setSaving(false);
    }
  };

  // --- PHOTOS helpers ---
  const updateAlbum = (index, field, value) => {
    const albums = [...photosForm.albums];
    albums[index] = { ...albums[index], [field]: value };
    setPhotosForm({ ...photosForm, albums });
  };
  const addAlbum = () => setPhotosForm({
    ...photosForm,
    albums: [...photosForm.albums, { id: Date.now(), title: '', count: '', coverImage: '', albumUrl: '' }]
  });
  const removeAlbum = (i) => setPhotosForm({ ...photosForm, albums: photosForm.albums.filter((_, idx) => idx !== i) });

  // --- CADET INFO helpers ---
  const updateArmyValue = (index, field, value) => {
    const armyValues = [...cadetInfoForm.armyValues];
    armyValues[index] = { ...armyValues[index], [field]: value };
    setCadetInfoForm({ ...cadetInfoForm, armyValues });
  };

  if (authLoading || (dataLoading && isAuthorized)) {
    return (
      <AdminPageSkeleton variant="tabs" bare={!!hideHeader} />
    );
  }

  if (permsLoading) return null;
  if (!isAuthorized) return <Navigate to="/admin/dashboard" />;

  return (
    <div className={hideHeader ? 'w-full' : 'flex-1 p-6 md:p-10 w-full'}>
      <div className="max-w-4xl mx-auto">

        {!hideHeader && <AdminPageHeader icon={FileText} title="Content" />}

        <Link to="/admin/site" className="flex items-start gap-3 bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 mb-6 text-sm text-blue-700 dark:text-blue-300 hover:bg-blue-500/15 transition-colors">
          <Info size={18} className="flex-shrink-0 mt-0.5" />
          <span>Your public pages, menu and colors are now edited in <strong>School Site</strong>. Open the site builder &rarr;</span>
        </Link>

        {/* Tabs */}
        <div className="flex bg-slate-200/50 dark:bg-white/5 p-1 rounded-2xl w-fit border border-slate-200 dark:border-white/5 mb-8">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-6 py-3 rounded-md text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === tab.id ? 'bg-yellow-500 text-slate-950 shadow-lg' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* --- GENERAL INFO (CADET INFO) TAB --- */}
        {activeTab === 'cadet-info' && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-white/5 p-8 rounded-3xl space-y-5">
              <div>
                <label className={labelClass}>Mission Statement</label>
                <input className={inputClass} value={cadetInfoForm.missionText} onChange={e => setCadetInfoForm({ ...cadetInfoForm, missionText: e.target.value })} />
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>JROTC Definition</label>
                  <input className={inputClass} value={cadetInfoForm.jrotcDefinition} onChange={e => setCadetInfoForm({ ...cadetInfoForm, jrotcDefinition: e.target.value })} />
                </div>
                <div>
                  <label className={labelClass}>LET Definition</label>
                  <input className={inputClass} value={cadetInfoForm.letDefinition} onChange={e => setCadetInfoForm({ ...cadetInfoForm, letDefinition: e.target.value })} />
                </div>
              </div>
              <div>
                <label className={labelClass}>Leadership Definition</label>
                <textarea className={`${inputClass} h-20 resize-none`} value={cadetInfoForm.leadershipDefinition} onChange={e => setCadetInfoForm({ ...cadetInfoForm, leadershipDefinition: e.target.value })} />
              </div>
              <div>
                <label className={labelClass}>Cadet Creed (one line each)</label>
                <textarea className={`${inputClass} h-40 resize-none`} value={cadetInfoForm.cadetCreed} onChange={e => setCadetInfoForm({ ...cadetInfoForm, cadetCreed: e.target.value })} />
              </div>
              <div>
                <label className={labelClass}>11 Principles of Leadership (one per line)</label>
                <textarea className={`${inputClass} h-48 resize-none`} value={(cadetInfoForm.principles || []).join('\n')} onChange={e => setCadetInfoForm({ ...cadetInfoForm, principles: e.target.value.split('\n') })} />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-white/5 p-8 rounded-3xl space-y-4">
              <h3 className="text-xs font-black text-yellow-600 dark:text-yellow-500 uppercase tracking-widest">Army Values</h3>
              {cadetInfoForm.armyValues.map((item, i) => (
                <div key={i} className="grid grid-cols-[50px_1fr_2fr] gap-3 items-center">
                  <input className={`${inputClass} text-center`} maxLength={1} value={item.l} onChange={e => updateArmyValue(i, 'l', e.target.value)} />
                  <input className={inputClass} placeholder="Value" value={item.v} onChange={e => updateArmyValue(i, 'v', e.target.value)} />
                  <input className={inputClass} placeholder="Description" value={item.d} onChange={e => updateArmyValue(i, 'd', e.target.value)} />
                </div>
              ))}
            </div>

            <button disabled={saving} onClick={() => saveTab('cadet-info', { ...cadetInfoForm, principles: linesToArray(cadetInfoForm.principles.join('\n')) })} className="w-full bg-yellow-500 text-slate-950 font-black uppercase py-5 rounded-2xl hover:bg-yellow-400 transition-all text-sm shadow-lg shadow-yellow-500/20 disabled:opacity-50 flex items-center justify-center gap-2">
              <Save size={18} /> Save General Info
            </button>
          </div>
        )}

        {/* --- PHOTOS TAB --- */}
        {activeTab === 'photos' && (
          <div className="space-y-6">
            <div className="flex items-start gap-2 bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 text-[11px] text-blue-700 dark:text-blue-300">
              <Info size={16} className="flex-shrink-0 mt-0.5" />
              Each album links to an external Google Photos URL. Cover images should be file paths from <code className="bg-blue-500/10 px-1 rounded">/public/covers/</code> (e.g. <code className="bg-blue-500/10 px-1 rounded">/covers/Yuletide2025.webp</code>).
            </div>

            <div className="space-y-4">
              {photosForm.albums.map((album, i) => (
                <div key={album.id ?? i} className="bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-white/5 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-black uppercase text-yellow-600 dark:text-yellow-500 tracking-widest">Album {i + 1}</span>
                    <button onClick={() => removeAlbum(i)} className="text-slate-400 hover:text-red-500 transition-colors" title="Remove album">
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div>
                    <label className={labelClass}>Album Title</label>
                    <input className={inputClass} value={album.title} onChange={e => updateAlbum(i, 'title', e.target.value)} placeholder="e.g. Military Ball 2025-2026" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className={labelClass}>Photo Count</label>
                      <input className={inputClass} value={album.count} onChange={e => updateAlbum(i, 'count', e.target.value)} placeholder="e.g. 248 Photos" />
                    </div>
                    <div>
                      <label className={labelClass}>Cover Image Path</label>
                      <input className={inputClass} value={album.coverImage} onChange={e => updateAlbum(i, 'coverImage', e.target.value)} placeholder="/covers/filename.webp" />
                    </div>
                  </div>
                  <div>
                    <label className={labelClass}>Google Photos Album URL</label>
                    <input className={inputClass} value={album.albumUrl} onChange={e => updateAlbum(i, 'albumUrl', e.target.value)} placeholder="https://photos.app.goo.gl/…" />
                  </div>
                </div>
              ))}
            </div>

            <button
              onClick={addAlbum}
              className="w-full py-4 border-2 border-dashed border-slate-300 dark:border-white/10 rounded-2xl text-xs font-black uppercase text-slate-400 hover:border-yellow-500 hover:text-yellow-600 dark:hover:text-yellow-500 transition-colors flex items-center justify-center gap-2"
            >
              <Plus size={14} /> Add Album
            </button>

            <button
              disabled={saving}
              onClick={() => saveTab('photos', photosForm)}
              className="w-full bg-yellow-500 text-slate-950 font-black uppercase py-5 rounded-2xl hover:bg-yellow-400 transition-all text-sm shadow-lg shadow-yellow-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Save size={18} /> Save Photo Gallery
            </button>
          </div>
        )}

      </div>

      {/* STATUS TOAST */}
      <AnimatePresence>
        {status && (
          <motion.div {...toastTimer.hold} initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }} className="fixed bottom-8 right-8 bg-yellow-500 text-slate-950 px-8 py-4 rounded-2xl font-black uppercase text-xs flex items-center gap-3 shadow-2xl z-[200]">
            <CheckCircle2 size={18} /> {status}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default AdminContent;
