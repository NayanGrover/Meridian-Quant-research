"use client";

import React, { useState, useRef, useEffect } from "react";
import { Moon, Sun, Palette } from "lucide-react";
import { useTheme, AVAILABLE_THEMES } from "./ThemeProvider";

export function ThemeToggle() {
  const { theme, setTheme, isDarkMode } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div style={{ position: "relative" }} ref={dropdownRef}>
      {/* Toggle Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: "40px",
          height: "40px",
          borderRadius: "8px",
          border: `1px solid var(--border)`,
          backgroundColor: "var(--surface-alt)",
          color: "var(--text)",
          cursor: "pointer",
          transition: "all 0.2s ease",
          padding: "0",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = "var(--surface-raised)";
          e.currentTarget.style.boxShadow = "var(--shadow-md)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = "var(--surface-alt)";
          e.currentTarget.style.boxShadow = "none";
        }}
        title="Toggle theme"
      >
        {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          style={{
            position: "absolute",
            top: "48px",
            right: "0",
            backgroundColor: "var(--surface-alt)",
            border: `1px solid var(--border)`,
            borderRadius: "8px",
            boxShadow: "var(--shadow-lg)",
            minWidth: "240px",
            zIndex: 50,
            overflow: "hidden",
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: "12px 16px",
              borderBottom: `1px solid var(--border)`,
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "12px",
              fontWeight: "600",
              color: "var(--text-muted)",
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            }}
          >
            <Palette size={14} />
            Appearance
          </div>

          {/* Theme Options */}
          <div style={{ padding: "8px" }}>
            {AVAILABLE_THEMES.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setTheme(t.id);
                  setIsOpen(false);
                }}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  margin: "0",
                  border: "none",
                  backgroundColor: theme === t.id ? "var(--accent-soft)" : "transparent",
                  color: theme === t.id ? "var(--accent-strong)" : "var(--text)",
                  textAlign: "left",
                  cursor: "pointer",
                  fontSize: "14px",
                  fontWeight: theme === t.id ? "600" : "500",
                  transition: "all 0.15s ease",
                  borderRadius: "6px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "2px",
                }}
                onMouseEnter={(e) => {
                  if (theme !== t.id) {
                    e.currentTarget.style.backgroundColor = "var(--surface-raised)";
                  }
                }}
                onMouseLeave={(e) => {
                  if (theme !== t.id) {
                    e.currentTarget.style.backgroundColor = "transparent";
                  }
                }}
              >
                <span style={{ fontWeight: "600" }}>{t.name}</span>
                <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: "400" }}>
                  {t.description}
                </span>
              </button>
            ))}
          </div>

          {/* Divider */}
          <div
            style={{
              height: "1px",
              backgroundColor: "var(--border)",
              margin: "0",
            }}
          />

          {/* Quick Toggle */}
          <div style={{ padding: "8px" }}>
            <button
              onClick={() => {
                setTheme(isDarkMode ? "professional-light" : "professional-dark");
                setIsOpen(false);
              }}
              style={{
                width: "100%",
                padding: "10px 12px",
                border: "none",
                backgroundColor: "transparent",
                color: "var(--text)",
                textAlign: "center",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: "500",
                transition: "all 0.15s ease",
                borderRadius: "6px",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = "var(--surface-raised)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = "transparent";
              }}
            >
              {isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default ThemeToggle;
