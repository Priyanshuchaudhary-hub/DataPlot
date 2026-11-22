"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, BarChart3, Database, Sparkles, ShieldCheck, Cpu, FileSpreadsheet } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col">
      {/* Navbar */}
      <header className="border-b border-slate-800 px-6 py-4 flex items-center justify-between max-w-7xl mx-auto w-full">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-emerald-500 flex items-center justify-center text-slate-950 font-black text-xl">
            DP
          </div>
          <span className="font-bold text-xl tracking-tight text-white">DataPilot AI</span>
        </div>
        <div className="flex items-center gap-4">
          <Link
            href="/login"
            className="text-sm font-medium text-slate-300 hover:text-white transition"
          >
            Sign In
          </Link>
          <Link
            href="/register"
            className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold rounded-lg transition"
          >
            Get Started
          </Link>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 flex flex-col items-center justify-center text-center px-6 py-20 max-w-5xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/60 border border-emerald-500/30 text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-8">
          <Sparkles className="h-3.5 w-3.5" />
          Next-Generation Conversational Business Intelligence
        </div>
        <h1 className="text-4xl sm:text-6xl font-black text-white tracking-tight leading-tight mb-6">
          Turn Raw Spreadsheets into <span className="text-emerald-400">Executive Insights</span> in Seconds
        </h1>
        <p className="text-lg sm:text-xl text-slate-400 max-w-3xl mb-10 leading-relaxed">
          Upload messy CSVs or Excel workbooks. Clean with deterministic transformations.
          Ask complex questions in plain English with hardened AST-verified SQL,
          and forecast future performance without writing code.
        </p>

        <div className="flex flex-col sm:flex-row items-center gap-4 mb-16">
          <Link
            href="/register"
            className="px-6 py-3.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-base flex items-center gap-2 shadow-lg shadow-emerald-500/20 transition"
          >
            Launch Free Workspace <ArrowRight className="h-5 w-5" />
          </Link>
          <Link
            href="/login"
            className="px-6 py-3.5 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-xl text-base border border-slate-700 transition"
          >
            Sign In to Existing Account
          </Link>
        </div>

        {/* Feature Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left w-full mt-12">
          <div className="p-6 rounded-2xl bg-slate-800/60 border border-slate-700/60">
            <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-4">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Automated Data Profiling</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Instant detection of missingness, outliers, duplicates, and column distributions with smart cleaning recommendations.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-800/60 border border-slate-700/60">
            <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-4">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Sandboxed Safe NL2SQL</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Every query is validated against strict SQLGlot AST allowlists and executed in an isolated, memory-capped DuckDB environment.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-slate-800/60 border border-slate-700/60">
            <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-4">
              <BarChart3 className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Forecasting & Anomaly Engine</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Chronological backtesting, baseline comparisons, and Isolation Forest anomaly detection with zero statistical leakage.
            </p>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-800 py-6 text-center text-xs text-slate-500">
        DataPilot AI — Secure, Scalable Business Intelligence Platform. All rights reserved.
      </footer>
    </div>
  );
}
