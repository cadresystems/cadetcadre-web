import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { ExternalLink, Image as ImageIcon, FolderOpen } from 'lucide-react';
import { usePageMeta } from '../hooks/usePageMeta';
import Reveal from '../components/Reveal';
import { livePageContent } from '../lib/db';
import { DEFAULT_PHOTOS } from '../data/defaultPageContent';

const Photos = () => {
  usePageMeta({
    title: 'Photo Gallery',
    description: 'Battalion event photo albums - parades, competitions, and community events.',
    path: '/photos',
  });

  const [photosContent, setPhotosContent] = useState(DEFAULT_PHOTOS);

  useEffect(() => {
    const unsub = livePageContent('photos', (value) => {
      if (value) setPhotosContent({ ...DEFAULT_PHOTOS, ...value });
    });
    return () => unsub();
  }, []);

  const albums = photosContent.albums || [];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pt-32 pb-20 px-6">
      <div className="max-w-7xl mx-auto">

        <Reveal>
        <header className="mb-16 text-left border-l-4 border-[oklch(79.5%_0.184_86.047)] pl-8">
          <div className="flex items-center gap-3 mb-2">
            <FolderOpen className="text-[oklch(79.5%_0.184_86.047)]" size={24} />
            <span className="text-[10px] font-black text-[oklch(79.5%_0.184_86.047)] uppercase tracking-[0.3em]">Official Archives</span>
          </div>
          <h1 className="text-6xl font-display font-bold text-slate-900 dark:text-white uppercase tracking-wide leading-none">
            Photo <span className="text-slate-400 dark:text-slate-500">Gallery</span>
          </h1>
        </header>
        </Reveal>

        {(!albums || albums.length === 0) && (
          <p className="text-slate-500 dark:text-slate-400 text-sm">No photo albums yet. Check back after the next event.</p>
        )}

        <Reveal delay={0.1}>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {albums.map((album) => (
            <motion.a
              key={album.id}
              href={album.albumUrl}
              target="_blank"
              rel="noopener noreferrer"
              whileHover={{ y: -10 }}
              className="group relative bg-slate-200 dark:bg-slate-900 rounded-3xl overflow-hidden border border-slate-200 dark:border-white/5 block shadow-lg dark:shadow-2xl transition-all duration-300 hover:border-[oklch(79.5%_0.184_86.047)]/30"
            >
              {/* Cover Image Container */}
              <div className="aspect-[4/5] overflow-hidden bg-slate-300 dark:bg-slate-800 flex items-center justify-center">
                {album.coverImage ? (
                  <img
                    src={album.coverImage}
                    className="w-full h-full object-cover opacity-70 group-hover:opacity-100 group-hover:scale-105 transition-[transform,opacity] duration-300 ease-out"
                    alt={album.title}
                    loading="lazy"
                    onError={(e) => { e.target.src = "https://via.placeholder.com/400x500?text=Image+Missing"; }}
                  />
                ) : (
                  <ImageIcon size={48} className="text-slate-400 dark:text-slate-700" />
                )}
              </div>

              {/* Tactical Gradient Overlay */}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />

              {/* UI Elements */}
              <div className="absolute bottom-0 left-0 p-8 w-full">
                <div className="flex items-center gap-2 mb-2">
                   <div className="h-1 w-1 rounded-full bg-[oklch(79.5%_0.184_86.047)] animate-pulse" />
                   <span className="text-[10px] font-black text-[oklch(79.5%_0.184_86.047)] uppercase tracking-widest">{album.count}</span>
                </div>
                <h3 className="text-3xl font-display font-bold text-white uppercase mb-6 tracking-wide">{album.title}</h3>

                <div className="inline-flex items-center gap-3 text-[10px] font-black text-white uppercase tracking-widest bg-white/5 border border-white/10 px-5 py-3 rounded-xl group-hover:bg-[oklch(79.5%_0.184_86.047)] group-hover:text-slate-950 transition-colors duration-300">
                  View External Album <ExternalLink size={14} />
                </div>
              </div>
            </motion.a>
          ))}
        </div>
        </Reveal>
      </div>
    </div>
  );
};

export default Photos;
