"use client";

import { useEffect, useState } from 'react';

export default function ThemeSwitcher() {
  const [theme, setTheme] = useState('light');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const savedTheme = localStorage.getItem('app-theme') || 'light';
    setTheme(savedTheme);
    applyTheme(savedTheme);
  }, []);

  const applyTheme = (newTheme: string) => {
    const root = document.documentElement; 
    
    if (newTheme === 'light') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', newTheme);
    }
    
    localStorage.setItem('app-theme', newTheme);
    setTheme(newTheme);
  };

  // Prevent hydration mismatch by not rendering until mounted
  if (!mounted) return null;

  return (
    <div className="flex gap-2 p-4 surface rounded-lg text-sm">
      <button onClick={() => applyTheme('light')} className="px-4 py-2 bg-slate-200 text-black rounded hover:bg-slate-300">
        Light
      </button>
      <button onClick={() => applyTheme('professional-dark')} className="px-4 py-2 bg-[#0A192F] text-white rounded hover:bg-[#112240]">
        Pro Dark
      </button>
      <button onClick={() => applyTheme('graphite')} className="px-4 py-2 bg-[#1c1f24] border border-gray-600 text-white rounded hover:bg-gray-800">
        Graphite
      </button>
      <button onClick={() => applyTheme('midnight')} className="px-4 py-2 bg-[#070b16] border border-indigo-900 text-indigo-200 rounded hover:bg-indigo-950">
        Midnight
      </button>
    </div>
  );
}