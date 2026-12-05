"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import { MOCK_REFERENCES } from "@/mocks/references";
import { ExamReference } from "@/types";
import {
  BookOpenCheck,
  Search,
  ExternalLink,
  ShieldCheck,
  Calendar,
  Building,
  FileText,
  Filter
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function ReferencesPage() {
  const { selectedExamId } = useAppStore();
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const filteredReferences = MOCK_REFERENCES.filter((ref) => {
    if (selectedType !== "ALL" && ref.sourceType !== selectedType) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const match = (ref.title + " " + ref.description + " " + ref.sourceOrganization).toLowerCase();
      if (!match.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-[26px] font-semibold tracking-tight text-foreground">
              Official Examination References & Syllabi
            </h1>
            <Badge variant="success" className="text-[11px] gap-1">
              <ShieldCheck className="w-3 h-3" />
              <span>Traceability Verified</span>
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Trace examination question provenance, official answer key revisions, and syllabus boundaries from authorized bodies.
          </p>
        </div>
      </div>

      {/* Official Portals Ribbon */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <a
          href="https://nta.ac.in/"
          target="_blank"
          rel="noopener noreferrer"
          className="coffee-glass-card coffee-interactive-lift p-3.5 text-left group block"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-xs text-[#ACC8DC]">NTA Official</span>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground group-hover:text-[#ACC8DC]" />
          </div>
          <p className="text-[11px] text-muted-foreground mt-1 truncate">National Testing Agency</p>
        </a>

        <a
          href="https://jeeadv.ac.in/"
          target="_blank"
          rel="noopener noreferrer"
          className="coffee-glass-card coffee-interactive-lift p-3.5 text-left group block"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-xs text-[#FFD47C]">JEE Advanced</span>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground group-hover:text-[#FFD47C]" />
          </div>
          <p className="text-[11px] text-muted-foreground mt-1 truncate">IIT Joint Admission Board</p>
        </a>

        <a
          href="https://www.comedk.org/"
          target="_blank"
          rel="noopener noreferrer"
          className="coffee-glass-card coffee-interactive-lift p-3.5 text-left group block"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-xs text-[#C8E89E]">COMEDK</span>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground group-hover:text-[#C8E89E]" />
          </div>
          <p className="text-[11px] text-muted-foreground mt-1 truncate">Karnataka Collegiate Board</p>
        </a>

        <a
          href="https://cetcell.mahacet.org/"
          target="_blank"
          rel="noopener noreferrer"
          className="coffee-glass-card coffee-interactive-lift p-3.5 text-left group block"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-xs text-[#FFD47C]">State CET Cell</span>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground group-hover:text-[#FFD47C]" />
          </div>
          <p className="text-[11px] text-muted-foreground mt-1 truncate">Maharashtra State Cell</p>
        </a>

        <a
          href="https://gate2026.iitg.ac.in/"
          target="_blank"
          rel="noopener noreferrer"
          className="coffee-glass-card coffee-interactive-lift p-3.5 text-left group block col-span-2 sm:col-span-1"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-xs text-[#ACC8DC]">GATE 2026</span>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground group-hover:text-[#ACC8DC]" />
          </div>
          <p className="text-[11px] text-muted-foreground mt-1 truncate">IIT Guwahati Portal</p>
        </a>
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-3.5">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
            <button
              onClick={() => setSelectedType("ALL")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all border ${
                selectedType === "ALL"
                  ? "bg-[#FFFAF5] text-[#251913] border-[#FFFAF5] font-semibold"
                  : "bg-[rgba(255,240,226,0.08)] hover:bg-[rgba(255,240,226,0.14)] text-[#E0D3C8] border-[rgba(255,240,226,0.16)]"
              }`}
            >
              All Types
            </button>
            <button
              onClick={() => setSelectedType("OFFICIAL_BULLETIN")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all border ${
                selectedType === "OFFICIAL_BULLETIN"
                  ? "bg-[#FFFAF5] text-[#251913] border-[#FFFAF5] font-semibold"
                  : "bg-[rgba(255,240,226,0.08)] hover:bg-[rgba(255,240,226,0.14)] text-[#E0D3C8] border-[rgba(255,240,226,0.16)]"
              }`}
            >
              Information Bulletins
            </button>
            <button
              onClick={() => setSelectedType("OFFICIAL_SYLLABUS")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all border ${
                selectedType === "OFFICIAL_SYLLABUS"
                  ? "bg-[#FFFAF5] text-[#251913] border-[#FFFAF5] font-semibold"
                  : "bg-[rgba(255,240,226,0.08)] hover:bg-[rgba(255,240,226,0.14)] text-[#E0D3C8] border-[rgba(255,240,226,0.16)]"
              }`}
            >
              Rationalised Syllabi
            </button>
            <button
              onClick={() => setSelectedType("EXAM_PATTERN")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all border ${
                selectedType === "EXAM_PATTERN"
                  ? "bg-[#FFFAF5] text-[#251913] border-[#FFFAF5] font-semibold"
                  : "bg-[rgba(255,240,226,0.08)] hover:bg-[rgba(255,240,226,0.14)] text-[#E0D3C8] border-[rgba(255,240,226,0.16)]"
              }`}
            >
              Pattern Notices
            </button>
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search references by title..."
              className="w-full pl-9 pr-3 py-2 text-xs min-h-[40px]"
            />
          </div>
        </div>
      </Card>

      {/* References Grid */}
      <div className="space-y-3.5">
        {filteredReferences.map((ref) => (
          <Card key={ref.id} className="p-5 space-y-3 coffee-interactive-lift">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[rgba(255,240,226,0.14)]">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[11px] tabular-nums">
                    {ref.examId.toUpperCase()} {ref.year}
                  </Badge>
                  <Badge variant="purple" className="text-[11px]">
                    {ref.sourceType.replace("_", " ")}
                  </Badge>
                </div>
                <h3 className="text-[15px] font-semibold text-foreground mt-1">{ref.title}</h3>
              </div>

              <a
                href={ref.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0"
              >
                <Button size="sm" variant="outline" className="text-xs h-8 gap-1.5">
                  <span>Visit Authority Portal</span>
                  <ExternalLink className="w-3 h-3" />
                </Button>
              </a>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              {ref.description}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[rgba(255,240,226,0.12)] text-[11px] text-muted-foreground tabular-nums">
              <div className="flex items-center gap-1.5">
                <Building className="w-3.5 h-3.5" />
                <span>{ref.sourceOrganization}</span>
              </div>

              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                <span>Last Verified: {ref.verifiedDate}</span>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

