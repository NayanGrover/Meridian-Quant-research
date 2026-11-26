"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type Theme = "professional-light" | "professional-dark" | "ocean-dark" | "nord";

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleDarkMode: () => void;
  isDarkMode: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const AVAILABLE_THEMES: { id: Theme; name: string; description: string }[] = [
  { id: "professional-light", name: "Professional Light", description: "Clean and professional light theme" },
  { id: "professional-dark", name: "Professional Dark", description: "Dark mode for reduced eye strain" },
  { id: "ocean-dark", name: "Ocean Dark", description: "Cool oceanic dark theme" },
  { id: "nord", name: "Nord", description: "Northern lights inspired theme" },
];

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("professional-light");
  const [mounted, setMounted] = useState(false);

  // Initialize theme from localStorage on mount
  useEffect(() => {
    const storedTheme = localStorage.getItem("theme") as Theme | null;
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;

    let initialTheme: Theme = "professional-light";
    
    if (storedTheme && AVAILABLE_THEMES.some(t => t.id === storedTheme)) {
      initialTheme = storedTheme;
    } else if (prefersDark) {
      initialTheme = "professional-dark";
    }

    setThemeState(initialTheme);
    document.documentElement.setAttribute("data-theme", initialTheme);
    setMounted(true);
  }, []);

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    localStorage.setItem("theme", newTheme);
    document.documentElement.setAttribute("data-theme", newTheme);
  };

  const toggleDarkMode = () => {
    const newTheme = theme === "professional-light" ? "professional-dark" : "professional-light";
    setTheme(newTheme);
  };

  const isDarkMode = theme.includes("dark");

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleDarkMode, isDarkMode }}>
      {mounted ? children : <div style={{ background: "white" }}>{children}</div>}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return context;
}
