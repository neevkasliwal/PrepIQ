"use client";

import React, { useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { EXAMINATIONS_LIST } from "@/mocks/examinations";
import { authService } from "@/services";
import { ExamId } from "@/types";
import {
  User,
  CheckCircle2,
  GraduationCap,
  Lock,
  Pencil,
  AlertCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";

function maskPersonalName(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "••••••••";
  return "•".repeat(Math.max(8, Math.min(trimmed.length, 16)));
}

function maskEmailAddress(value: string): string {
  const parts = value.split("@");
  if (parts.length !== 2) return maskPersonalName(value);
  return `${"•".repeat(Math.max(5, Math.min(parts[0].length, 10)))}@${"•".repeat(Math.max(6, Math.min(parts[1].length, 12)))}`;
}

export default function SettingsPage() {
  const {
    currentUser,
    setUser,
    selectedExamId,
    setSelectedExam
  } = useAppStore();

  const [targetScore, setTargetScore] = useState(currentUser.targetScore);
  const [stage, setStage] = useState(currentUser.preparationStage);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [isPasswordPromptOpen, setIsPasswordPromptOpen] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [authError, setAuthError] = useState("");
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleRequestEdit = () => {
    setAuthError("");
    setPasswordInput("");
    setIsPasswordPromptOpen(true);
  };

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");

    const entered = passwordInput;
    setPasswordInput("");

    if (!entered) {
      setAuthError("Please enter your password to unlock profile editing.");
      return;
    }

    setIsVerifying(true);
    try {
      const res = await authService.verifyPassword(currentUser.email, entered);
      if (res?.verified) {
        setIsUnlocked(true);
        setIsPasswordPromptOpen(false);
      } else {
        setAuthError("Password verification failed. Profile fields remain locked.");
      }
    } catch {
      setAuthError("Invalid password. Profile fields remain locked.");
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSelectExam = (examId: ExamId) => {
    if (!isUnlocked) return;
    setSelectedExam(examId);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isUnlocked) return;

    const updates = {
      targetScore,
      preparationStage: stage as any,
      targetExamId: selectedExamId
    };
    setUser(updates);
    await authService.updateProfile(updates).catch(() => {});
    setIsUnlocked(false);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const handleCancelEdit = () => {
    setTargetScore(currentUser.targetScore);
    setStage(currentUser.preparationStage);
    setIsUnlocked(false);
    setIsPasswordPromptOpen(false);
    setPasswordInput("");
    setAuthError("");
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Header */}
      <div>
        <h1 className="text-[26px] font-semibold tracking-tight text-foreground">
          Settings & Profile Controls
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Manage student profile parameters and target examination configurations.
        </p>
      </div>

      {/* Target Examination Switcher */}
      <Card className="p-5 space-y-4">
        <CardTitle className="text-[15px] font-semibold flex items-center justify-between pb-2.5 border-b border-[rgba(255,240,226,0.14)]">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-[#FFD47C]" />
            <span>Active Target Examination</span>
          </div>
          {!isUnlocked && (
            <span className="text-[11px] font-normal text-muted-foreground flex items-center gap-1">
              <Lock className="w-3 h-3" />
              Locked
            </span>
          )}
        </CardTitle>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {EXAMINATIONS_LIST.map((exam) => {
            const isSelected = exam.id === selectedExamId;
            return (
              <button
                key={exam.id}
                type="button"
                disabled={!isUnlocked}
                onClick={() => handleSelectExam(exam.id)}
                className={`p-3.5 rounded-[16px] border text-left text-xs transition-all ${
                  !isUnlocked ? "opacity-75 cursor-not-allowed" : "cursor-pointer"
                } ${
                  isSelected
                    ? "border-[#FFD47C] bg-[rgba(255,212,124,0.14)] text-[#FFFAF5] font-semibold"
                    : "border-[rgba(255,240,226,0.16)] bg-[rgba(255,240,226,0.06)] hover:bg-[rgba(255,240,226,0.12)] text-foreground"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span>{exam.name}</span>
                  {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-[#FFD47C] shrink-0" />}
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5 font-normal">{exam.conductingBody}</div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Profile & Target Score Settings */}
      <Card className="p-5 space-y-4">
        <CardTitle className="text-[15px] font-semibold flex items-center justify-between pb-2.5 border-b border-[rgba(255,240,226,0.14)]">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[#FFD47C]" />
            <span>Student Preparation Profile</span>
          </div>
          {!isUnlocked && (
            <span className="text-[11px] font-normal text-muted-foreground flex items-center gap-1">
              <Lock className="w-3 h-3" />
              Locked until password verified
            </span>
          )}
        </CardTitle>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-[12.5px] font-medium text-[#E0D3C8]">Student Name</label>
              <input
                type="text"
                value={maskPersonalName(currentUser.name)}
                readOnly
                disabled
                aria-label="Student Name (Masked)"
                className="w-full text-xs px-3 py-2 min-h-[40px] opacity-70 tracking-widest cursor-default"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12.5px] font-medium text-[#E0D3C8]">Registered Email</label>
              <input
                type="text"
                value={maskEmailAddress(currentUser.email)}
                readOnly
                disabled
                aria-label="Registered Email (Masked)"
                className="w-full text-xs px-3 py-2 min-h-[40px] opacity-70 tracking-wider cursor-default"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12.5px] font-medium text-[#E0D3C8]">Target Score Goal (Marks)</label>
              <input
                type="number"
                value={targetScore}
                onChange={(e) => setTargetScore(Number(e.target.value))}
                disabled={!isUnlocked}
                className={`w-full text-xs px-3 py-2 min-h-[40px] tabular-nums ${
                  isUnlocked ? "" : "opacity-65 cursor-not-allowed"
                }`}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12.5px] font-medium text-[#E0D3C8]">Preparation Phase</label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as any)}
                disabled={!isUnlocked}
                className={`w-full text-xs px-3 py-2 min-h-[40px] ${
                  isUnlocked ? "" : "opacity-65 cursor-not-allowed"
                }`}
              >
                <option value="Beginner">Beginner (Syllabus initiation)</option>
                <option value="Intermediate">Intermediate (Concepts covered)</option>
                <option value="Advanced">Advanced (High-yield PYQs)</option>
                <option value="Revision">Revision (Grand CBT Mocks)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[rgba(255,240,226,0.14)]">
            {savedSuccess ? (
              <span className="text-xs text-[#C8E89E] font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Preferences Saved Successfully</span>
              </span>
            ) : (
              <div />
            )}

            {isUnlocked ? (
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handleCancelEdit} className="text-xs h-8">
                  Cancel
                </Button>
                <Button type="submit" size="sm" className="text-xs h-8">
                  Save Profile Preferences
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleRequestEdit}
                className="text-xs h-8 gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit</span>
              </Button>
            )}
          </div>
        </form>

        {/* Password Verification Box for Unlocking Profile Preferences */}
        {isPasswordPromptOpen && !isUnlocked && (
          <form
            onSubmit={handleVerifyPassword}
            className="p-4 rounded-[16px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.16)] space-y-3 animate-in fade-in-50"
          >
            <div className="space-y-0.5">
              <label htmlFor="profile-verify-password" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#FFD47C]" />
                <span>Enter your account password to edit profile preferences</span>
              </label>
              <p className="text-[11px] text-muted-foreground">
                Verified directly against your account credentials without storing your password.
              </p>
            </div>

            {authError && (
              <div className="p-2.5 rounded-[12px] bg-[rgba(255,173,160,0.14)] border border-[rgba(255,173,160,0.32)] text-[#FFADA0] text-xs flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="profile-verify-password"
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter account password"
                autoComplete="current-password"
                className="flex-1 text-xs px-3 py-2 min-h-[40px]"
                required
              />
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setIsPasswordPromptOpen(false);
                    setPasswordInput("");
                    setAuthError("");
                  }}
                  className="text-xs h-9"
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={isVerifying} className="text-xs h-9">
                  {isVerifying ? "Verifying..." : "Verify & Unlock"}
                </Button>
              </div>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
