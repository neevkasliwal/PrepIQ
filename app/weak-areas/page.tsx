"use client";

import React from "react";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import {
  AlertTriangle,
  ArrowRight,
  Zap,
  HelpCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

export default function WeakAreasPage() {
  const { selectedExamId } = useAppStore();

  const weakChapters = [
    {
      id: "chap-lom",
      name: "Laws of Motion & Friction",
      subject: "Physics",
      subjectColor: "text-[#ACC8DC]",
      accuracy: 66.7,
      totalAttempts: 3,
      correctCount: 2,
      incorrectCount: 1,
      errorPattern: "Calculated normal force without checking if plane inclination was less than the angle of repose (tan 30° = 0.577 < μs = 0.600).",
      targetSubjectId: "sub-phy",
      keyConcept: "Static friction threshold & Angle of Repose",
      suggestedActionText: "Practice 5 Curated Friction Problems"
    },
    {
      id: "chap-defint",
      name: "Definite Integrals & Differential Equations",
      subject: "Mathematics",
      subjectColor: "text-[#FFD47C]",
      accuracy: 66.7,
      totalAttempts: 3,
      correctCount: 2,
      incorrectCount: 1,
      errorPattern: "Omitted division by 2 after adding integrals I + I = 2I in King's symmetry property.",
      targetSubjectId: "sub-math",
      keyConcept: "King's property symmetry & Leibnitz Rule",
      suggestedActionText: "Practice 5 Definite Integrals"
    }
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-[26px] font-semibold tracking-tight text-foreground">
              Weak-Area Diagnostics & Remediation
            </h1>
            <Badge variant="destructive" className="text-[11px]">
              2 Active Focus Areas
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Derived from diagnostic test attempts. PrepIQ isolates recurring conceptual errors and recommends surgical practice drills.
          </p>
        </div>

        <Link href="/pyqs?mode=generate">
          <Button size="sm" className="gap-1.5 text-xs">
            <Zap className="w-3.5 h-3.5" />
            <span>Generate Remedial Practice Drill</span>
          </Button>
        </Link>
      </div>

      {/* Priority Alert Box */}
      <div className="p-4 rounded-[18px] bg-[rgba(255,212,124,0.12)] border border-[rgba(255,212,124,0.3)] flex items-start gap-3.5 text-xs">
        <AlertTriangle className="w-5 h-5 text-[#FFD47C] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <strong className="font-semibold text-[#FFD47C] text-[15px] block">
            Targeted Remediation Protocol Activated
          </strong>
          <p className="text-[#E0D3C8] leading-relaxed">
            Aarav, your conceptual foundation in Organic Chemistry is already operating at <strong className="text-[#FFFAF5]">100% accuracy</strong>. Remedying the 2 chapters below will prevent approximately <strong className="text-[#FFFAF5]">10 marks in negative penalties</strong> in upcoming full CBT tests.
          </p>
        </div>
      </div>

      {/* Weak Chapters Detailed Cards */}
      <div className="space-y-4">
        {weakChapters.map((item, idx) => (
          <Card key={item.id} className="p-5 space-y-4 border-l-4 border-l-[#FFADA0]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[rgba(255,240,226,0.14)]">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="tabular-nums text-xs font-semibold text-muted-foreground">0{idx + 1}.</span>
                  <h3 className="text-[15px] font-semibold text-foreground">{item.name}</h3>
                  <Badge variant="outline" className={`text-[11px] ${item.subjectColor} font-semibold`}>
                    {item.subject}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">Focus Concept: <strong className="text-foreground">{item.keyConcept}</strong></p>
              </div>

              <div className="flex items-center gap-4 text-xs tabular-nums">
                <div>
                  <span className="text-[11px] text-muted-foreground block">Chapter Accuracy</span>
                  <span className="text-sm font-semibold text-[#FFADA0]">{item.accuracy}%</span>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground block">Outcomes</span>
                  <span className="text-xs text-foreground font-semibold">{item.correctCount} Correct / {item.incorrectCount} Misstep</span>
                </div>
              </div>
            </div>

            {/* Error Pattern Diagnosis */}
            <div className="p-3.5 rounded-[14px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] space-y-1 text-xs">
              <span className="text-[11px] font-semibold text-[#FFADA0] uppercase tracking-wider block">
                Observed Diagnostic Error Pattern
              </span>
              <p className="text-[#E0D3C8] leading-relaxed">
                {item.errorPattern}
              </p>
            </div>

            {/* Remedial Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[rgba(255,240,226,0.12)] text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/pyqs?mode=generate&chapter=${item.id}&subject=${item.targetSubjectId}`}>
                  <Button size="sm" className="h-8 text-xs bg-[#C8E89E] hover:bg-[#b5d98a] text-[#251913] font-semibold gap-1">
                    <Zap className="w-3 h-3" />
                    <span>{item.suggestedActionText}</span>
                  </Button>
                </Link>

                <Link href={`/pyqs?chapter=${item.id}`}>
                  <Button size="sm" variant="outline" className="h-8 text-xs gap-1">
                    <HelpCircle className="w-3 h-3 text-[#FFD47C]" />
                    <span>Explore Chapter PYQs</span>
                  </Button>
                </Link>
              </div>

              <Link href="/history/attempt-demo-01" className="text-xs text-[#FFD47C] hover:underline flex items-center gap-1">
                <span>Inspect Test Mistake</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

