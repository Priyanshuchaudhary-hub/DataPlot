"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Database,
  Sparkles,
  ShieldCheck,
  Cpu,
  FileSpreadsheet,
  CheckCircle2,
  Lock,
  Zap,
} from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-[#1E1B2E] flex flex-col selection:bg-[#F3EEFF] selection:text-[#8B6CE8]">
      {/* Navbar */}
      <header className="border-b border-[#E9E2FF] bg-white/90 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-gradient-primary flex items-center justify-center text-white font-black text-base shadow-sm shadow-[#8B6CE8]/30">
              DP
            </div>
            <span className="font-bold text-lg tracking-tight text-[#1E1B2E]">DataPilot AI</span>
          </div>
          <div className="flex items-center gap-4">
            <Link
              href="/login"
              className="text-sm font-semibold text-[#77718A] hover:text-[#1E1B2E] transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="px-4 py-2 bg-gradient-primary text-white text-sm font-semibold rounded-xl shadow-sm shadow-[#8B6CE8]/25 hover:shadow-md hover:shadow-[#8B6CE8]/35 transition-all duration-200"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 flex flex-col items-center justify-center text-center px-6 pt-16 pb-24 max-w-6xl mx-auto bg-gradient-canvas w-full">
        {/* Announcement Badge */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F3EEFF] border border-[#E9E2FF] text-[#8B6CE8] text-xs font-semibold uppercase tracking-wider mb-8 shadow-xs animate-in fade-in slide-in-from-bottom-2 duration-300">
          <Sparkles className="h-3.5 w-3.5 text-[#8B6CE8]" />
          Next-Generation Conversational Business Intelligence
        </div>

        {/* Heading */}
        <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold text-[#1E1B2E] tracking-tight leading-[1.1] mb-6 max-w-4xl">
          Turn Raw Spreadsheets into{" "}
          <span className="bg-gradient-to-r from-[#A58AF8] to-[#8B6CE8] bg-clip-text text-transparent">
            Executive Insights
          </span>{" "}
          in Seconds
        </h1>

        <p className="text-base sm:text-xl text-[#77718A] max-w-3xl mb-10 leading-relaxed font-normal">
          Upload messy CSVs or Excel workbooks. Clean with deterministic transformations, ask
          complex questions in plain English with hardened AST-verified SQL, and forecast future
          performance without writing code.
        </p>

        {/* CTA Buttons */}
        <div className="flex flex-col sm:flex-row items-center gap-4 mb-16">
          <Link
            href="/register"
            className="w-full sm:w-auto px-7 py-3.5 bg-gradient-primary text-white font-bold rounded-xl text-base flex items-center justify-center gap-2.5 shadow-md shadow-[#8B6CE8]/30 hover:shadow-lg hover:shadow-[#8B6CE8]/40 hover:opacity-95 transition-all duration-200"
          >
            Launch Free Workspace <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/login"
            className="w-full sm:w-auto px-7 py-3.5 bg-white hover:bg-[#F8F6FF] text-[#1E1B2E] font-semibold rounded-xl text-base border border-[#E9E2FF] shadow-subtle hover:border-[#A58AF8] transition-all duration-200"
          >
            Sign In to Existing Account
          </Link>
        </div>

        {/* Mockup Preview Card */}
        <div className="w-full bg-white rounded-3xl border border-[#E9E2FF] p-4 sm:p-6 shadow-card mb-20 text-left">
          <div className="flex items-center justify-between pb-4 border-b border-[#E9E2FF] mb-6">
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full bg-[#E9E2FF]" />
              <div className="h-3 w-3 rounded-full bg-[#E9E2FF]" />
              <div className="h-3 w-3 rounded-full bg-[#E9E2FF]" />
              <span className="text-xs font-mono text-[#77718A] ml-2">datapilot://workspace/demo</span>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#8B6CE8] bg-[#F3EEFF] px-2.5 py-1 rounded-lg border border-[#E9E2FF]">
              <Lock className="h-3 w-3" /> DuckDB Sandboxed (Read-Only)
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-[#F8F6FF] border border-[#E9E2FF]">
              <span className="text-[11px] uppercase font-bold text-[#77718A]">NL2SQL Prompt</span>
              <p className="text-sm font-semibold text-[#1E1B2E] mt-1">
                &ldquo;Show monthly revenue by product category with &gt; 15% margin&rdquo;
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#F8F6FF] border border-[#E9E2FF]">
              <span className="text-[11px] uppercase font-bold text-[#77718A]">AST Verification</span>
              <p className="text-xs font-mono text-[#16A36A] mt-1 flex items-center gap-1.5 font-bold">
                <CheckCircle2 className="h-3.5 w-3.5" /> SELECT ONLY • ZERO SIDE-EFFECTS
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#F8F6FF] border border-[#E9E2FF]">
              <span className="text-[11px] uppercase font-bold text-[#77718A]">Latency</span>
              <p className="text-sm font-bold text-[#8B6CE8] mt-1">18ms Execution (In-Memory)</p>
            </div>
          </div>
        </div>

        {/* Feature Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left w-full">
          <div className="p-7 rounded-2xl bg-white border border-[#E9E2FF] shadow-subtle hover:shadow-card transition-all duration-200">
            <div className="h-11 w-11 rounded-xl bg-[#F3EEFF] text-[#8B6CE8] flex items-center justify-center mb-5">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-[#1E1B2E] mb-2">Automated Data Profiling</h3>
            <p className="text-sm text-[#77718A] leading-relaxed">
              Instant detection of missingness, outliers, duplicates, and column distributions with
              smart cleaning recommendations and immutable Parquet artifacts.
            </p>
          </div>

          <div className="p-7 rounded-2xl bg-white border border-[#E9E2FF] shadow-subtle hover:shadow-card transition-all duration-200">
            <div className="h-11 w-11 rounded-xl bg-[#F3EEFF] text-[#8B6CE8] flex items-center justify-center mb-5">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-[#1E1B2E] mb-2">Sandboxed Safe NL2SQL</h3>
            <p className="text-sm text-[#77718A] leading-relaxed">
              Every query is validated against strict SQLGlot AST allowlists and executed in an
              isolated, memory-capped DuckDB environment with zero external access.
            </p>
          </div>

          <div className="p-7 rounded-2xl bg-white border border-[#E9E2FF] shadow-subtle hover:shadow-card transition-all duration-200">
            <div className="h-11 w-11 rounded-xl bg-[#F3EEFF] text-[#8B6CE8] flex items-center justify-center mb-5">
              <BarChart3 className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-[#1E1B2E] mb-2">Forecasting & Anomaly Engine</h3>
            <p className="text-sm text-[#77718A] leading-relaxed">
              Chronological backtesting, baseline comparisons, and Isolation Forest anomaly detection
              with automated model selection and zero statistical leakage.
            </p>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#E9E2FF] py-8 text-center text-xs text-[#77718A] bg-white">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="h-5 w-5 rounded-md bg-gradient-primary flex items-center justify-center text-white text-[10px] font-black">
              DP
            </div>
            <span className="font-semibold text-[#1E1B2E]">DataPilot AI</span>
            <span>— Enterprise Business Intelligence</span>
          </div>
          <p>© 2026 DataPilot AI. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
