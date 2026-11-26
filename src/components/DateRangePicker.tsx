"use client";

import React, { useState } from "react";
import { Calendar, ChevronDown } from "lucide-react";

export type DateRange = "1mo" | "3mo" | "6mo" | "1y" | "2y" | "5y" | "10y" | "max" | "custom";

export interface DateRangeOption {
  id: DateRange;
  label: string;
  description: string;
  months: number | null;
}

export const DATE_RANGE_OPTIONS: DateRangeOption[] = [
  { id: "1mo", label: "1 Month", description: "Last 30 days", months: 1 },
  { id: "3mo", label: "3 Months", description: "Last 90 days", months: 3 },
  { id: "6mo", label: "6 Months", description: "Last 180 days", months: 6 },
  { id: "1y", label: "1 Year", description: "Last 365 days", months: 12 },
  { id: "2y", label: "2 Years", description: "Last 2 years", months: 24 },
  { id: "5y", label: "5 Years", description: "Last 5 years", months: 60 },
  { id: "10y", label: "10 Years", description: "Last 10 years", months: 120 },
  { id: "max", label: "Max", description: "All available data", months: null },
  { id: "custom", label: "Custom", description: "Pick exact dates", months: null },
];

interface DateRangePickerProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
  onCustomDatesChange?: (startDate: string, endDate: string) => void;
  disabled?: boolean;
}

export function DateRangePicker({
  value,
  onChange,
  onCustomDatesChange,
  disabled = false,
}: DateRangePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [showCustom, setShowCustom] = useState(false);

  const selectedOption = DATE_RANGE_OPTIONS.find((opt) => opt.id === value);

  const handleSelectRange = (range: DateRange) => {
    if (range === "custom") {
      setShowCustom(true);
    } else {
      onChange(range);
      setIsOpen(false);
      setShowCustom(false);
    }
  };

  const handleCustomConfirm = () => {
    if (customStartDate && customEndDate) {
      if (new Date(customStartDate) >= new Date(customEndDate)) {
        alert("Start date must be before end date");
        return;
      }
      onChange("custom");
      onCustomDatesChange?.(customStartDate, customEndDate);
      setIsOpen(false);
      setShowCustom(false);
    } else {
      alert("Please select both start and end dates");
    }
  };

  const handleCustomCancel = () => {
    setShowCustom(false);
    setCustomStartDate("");
    setCustomEndDate("");
  };

  return (
    <div style={{ position: "relative", display: "inline-block", minWidth: "200px" }}>
      {/* Main Button */}
      <button
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        style={{
          width: "100%",
          padding: "10px 12px",
          borderRadius: "8px",
          border: `1px solid var(--border)`,
          backgroundColor: "var(--surface-alt)",
          color: "var(--text)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          cursor: disabled ? "not-allowed" : "pointer",
          transition: "all 0.2s ease",
          fontSize: "14px",
          fontWeight: "500",
          opacity: disabled ? 0.6 : 1,
        }}
        onMouseEnter={(e) => !disabled && (e.currentTarget.style.backgroundColor = "var(--surface-raised)")}
        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "var(--surface-alt)")}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <Calendar size={16} />
          <span>{selectedOption?.label || "Select range"}</span>
        </div>
        <ChevronDown size={16} style={{ transition: "transform 0.2s", transform: isOpen ? "rotate(180deg)" : "" }} />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          style={{
            position: "absolute",
            top: "100%",
            left: 0,
            right: 0,
            marginTop: "8px",
            backgroundColor: "var(--surface-alt)",
            border: `1px solid var(--border)`,
            borderRadius: "8px",
            boxShadow: "var(--shadow-lg)",
            zIndex: 50,
            minWidth: "280px",
          }}
        >
          {!showCustom ? (
            <div style={{ padding: "8px" }}>
              {/* Quick Select Options */}
              {DATE_RANGE_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  onClick={() => handleSelectRange(option.id)}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    marginBottom: "4px",
                    border: "none",
                    backgroundColor: value === option.id ? "var(--accent-soft)" : "transparent",
                    color: value === option.id ? "var(--accent-strong)" : "var(--text)",
                    textAlign: "left",
                    cursor: "pointer",
                    borderRadius: "6px",
                    transition: "all 0.15s ease",
                    display: "flex",
                    flexDirection: "column",
                    gap: "2px",
                  }}
                  onMouseEnter={(e) => {
                    if (value !== option.id) {
                      e.currentTarget.style.backgroundColor = "var(--surface-raised)";
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (value !== option.id) {
                      e.currentTarget.style.backgroundColor = "transparent";
                    }
                  }}
                >
                  <span style={{ fontWeight: value === option.id ? "600" : "500", fontSize: "14px" }}>
                    {option.label}
                  </span>
                  <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: "400" }}>
                    {option.description}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            /* Custom Date Range Form */
            <div style={{ padding: "16px" }}>
              <h3 style={{ margin: "0 0 12px 0", fontSize: "14px", fontWeight: "600", color: "var(--text)" }}>
                Custom Date Range
              </h3>

              <div style={{ marginBottom: "12px" }}>
                <label style={{ display: "block", fontSize: "12px", fontWeight: "600", marginBottom: "6px", color: "var(--text-muted)" }}>
                  Start Date
                </label>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "6px",
                    border: `1px solid var(--border)`,
                    backgroundColor: "var(--surface)",
                    color: "var(--text)",
                    fontSize: "14px",
                    fontFamily: "inherit",
                  }}
                />
              </div>

              <div style={{ marginBottom: "16px" }}>
                <label style={{ display: "block", fontSize: "12px", fontWeight: "600", marginBottom: "6px", color: "var(--text-muted)" }}>
                  End Date
                </label>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "6px",
                    border: `1px solid var(--border)`,
                    backgroundColor: "var(--surface)",
                    color: "var(--text)",
                    fontSize: "14px",
                    fontFamily: "inherit",
                  }}
                />
              </div>

              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  onClick={handleCustomConfirm}
                  style={{
                    flex: 1,
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "none",
                    backgroundColor: "var(--accent-strong)",
                    color: "white",
                    cursor: "pointer",
                    fontWeight: "600",
                    fontSize: "13px",
                    transition: "all 0.2s ease",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.9")}
                  onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
                >
                  Apply
                </button>
                <button
                  onClick={handleCustomCancel}
                  style={{
                    flex: 1,
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: `1px solid var(--border)`,
                    backgroundColor: "transparent",
                    color: "var(--text)",
                    cursor: "pointer",
                    fontWeight: "600",
                    fontSize: "13px",
                    transition: "all 0.2s ease",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--surface-raised)")}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default DateRangePicker;