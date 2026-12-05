"use client";

import React from "react";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import {
  History,
  Clock,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Play,
  ArrowRight,
  BarChart3,
  Calendar,
  FileText
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function HistoryPage() {
  const { testAttempts } = useAppStore();

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[26px] font-semibold tracking-tight text-foreground">
              Previous Test Attempts
            </h1>
            <Badge variant="secondary" className="text-[11px]">
              Audit Trail
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Complete archive of computer-based examinations, sectional scores, question responses, and latency metrics.
          </p>
        </div>

        <Link href="/tests">
          <Button size="sm" className="gap-1.5 text-xs">
            <Play className="w-3.5 h-3.5 fill-[#251913]" />
            <span>Attempt New CBT Test</span>
          </Button>
        </Link>
      </div>

      {/* Attempts List */}
      <div className="space-y-3.5">
        {testAttempts.map((att) => (
          <Card key={att.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 coffee-interactive-lift">
            <div className="space-y-1.5 max-w-xl">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-[11px]">
                  {att.examId.toUpperCase()}
                </Badge>
                <span className="text-[11px] text-muted-foreground flex items-center gap-1 tabular-nums">
                  <Calendar className="w-3 h-3" />
                  {new Date(att.submittedAt).toLocaleDateString()}
                </span>
              </div>
              <h3 className="text-[15px] font-semibold text-foreground leading-snug">{att.testTitle}</h3>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
                <span className="text-[#C8E89E] font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {att.correctCount} Correct
                </span>
                <span>•</span>
                <span className="text-[#FFADA0] font-semibold flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {att.incorrectCount} Missteps
                </span>
                <span>•</span>
                <span>
                  {att.unattemptedCount} Skipped
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {Math.round(att.durationSeconds / 60)} mins
                </span>
              </div>
            </div>

            {/* Score & Actions */}
            <div className="flex items-center justify-between md:justify-end gap-6 pt-3 md:pt-0 border-t md:border-t-0 border-[rgba(255,240,226,0.14)]">
              <div className="text-right tabular-nums">
                <div className="text-xl font-semibold text-foreground">
                  {att.totalScore} <span className="text-xs text-muted-foreground font-normal">/ {att.maxScore}</span>
                </div>
                <div className="text-[11px] text-[#C8E89E] font-semibold">
                  {att.accuracyPercentage}% Accuracy
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Link href={`/history/${att.id}`}>
                  <Button size="sm" variant="default" className="text-xs h-8 px-3 gap-1.5">
                    <span>Review Solutions</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>

                <Link href={`/tests/cbt/${att.testId}`}>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-xs h-8 px-2.5 text-muted-foreground hover:text-foreground"
                    title="Reattempt this test"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

