"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import { MathView } from "@/components/ui/math-view";
import {
  BotMessageSquare,
  Sparkles,
  Send,
  User,
  RotateCcw,
  ArrowRight,
  ExternalLink,
  Flame,
  HelpCircle,
  Zap,
  BarChart3
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function MentorPage() {
  const { chatMessages, sendChatMessage, clearChat, isChatTyping, currentUser } = useAppStore();
  const [inputText, setInputText] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const suggestedPrompts = [
    "Analyse my last three tests",
    "Find my weakest chapters",
    "Explain my incorrect answers",
    "Generate questions on my weakest topic",
    "Create a seven-day study plan",
    "Show me important PYQs from my weakest chapter"
  ];

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    sendChatMessage(inputText);
    setInputText("");
  };

  const handlePromptClick = (prompt: string) => {
    sendChatMessage(prompt);
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, isChatTyping]);

  return (
    <div className="h-[calc(100vh-10rem)] flex flex-col max-w-6xl mx-auto space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-[rgba(255,240,226,0.14)] shrink-0">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-full coffee-grad-violet flex items-center justify-center text-[#FFFAF5] border border-[rgba(255,240,226,0.22)]">
            <BotMessageSquare className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-[17px] font-semibold tracking-tight text-foreground">
                PrepIQ AI Mentor
              </h1>
              <Badge variant="purple" className="text-[11px]">
                Context-Aware Assistant
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Synthesizing diagnostics, PYQ patterns, and study materials for {currentUser.name} ({currentUser.targetExamId.toUpperCase()})
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={clearChat}
          className="text-xs h-8 gap-1 text-muted-foreground hover:text-foreground"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset Session</span>
        </Button>
      </div>

      {/* Main Conversation Stream */}
      <div className="flex-1 overflow-y-auto space-y-4 p-4 rounded-[20px] bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)]">
        {chatMessages.map((msg) => {
          const isBot = msg.sender === "assistant";

          return (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${isBot ? "" : "flex-row-reverse"}`}
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 font-semibold text-xs border border-[rgba(255,240,226,0.22)] ${
                  isBot
                    ? "coffee-grad-violet text-[#FFFAF5]"
                    : "coffee-grad-amber text-[#FFFAF5]"
                }`}
              >
                {isBot ? <Sparkles className="w-4 h-4" /> : "AS"}
              </div>

              <div
                className={`max-w-2xl p-4 rounded-[18px] text-xs sm:text-sm leading-relaxed space-y-3 ${
                  isBot
                    ? "bg-[rgba(255,240,226,0.08)] border border-[rgba(255,240,226,0.16)] text-foreground"
                    : "bg-[rgba(255,212,124,0.16)] border border-[rgba(255,212,124,0.3)] text-[#FFFAF5] font-medium"
                }`}
              >
                <div className="math-content">
                  <MathView content={msg.content} />
                </div>

                {/* Suggested Action Buttons if present */}
                {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[rgba(255,240,226,0.14)]">
                    {msg.suggestedActions.map((action, aIdx) => (
                      <Link key={aIdx} href={action.route}>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs gap-1.5 font-medium"
                        >
                          <span>{action.label}</span>
                          <ArrowRight className="w-3 h-3" />
                        </Button>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isChatTyping && (
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full coffee-grad-violet text-[#FFFAF5] flex items-center justify-center text-xs">
              <Sparkles className="w-4 h-4 animate-spin" />
            </div>
            <div className="p-3 rounded-[16px] bg-[rgba(255,240,226,0.08)] border border-[rgba(255,240,226,0.14)] text-xs text-muted-foreground flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#FFD47C] animate-pulse" />
              <span>Analyzing diagnostic attempts & syllabus taxonomy...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Prompt Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 shrink-0">
        <span className="text-[11px] font-medium text-muted-foreground shrink-0 mr-1">
          Suggestions:
        </span>
        {suggestedPrompts.map((p, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handlePromptClick(p)}
            className="px-3 py-1 rounded-full border border-[rgba(255,240,226,0.16)] bg-[rgba(255,240,226,0.08)] hover:bg-[rgba(255,240,226,0.16)] text-foreground text-xs whitespace-nowrap transition-colors cursor-pointer"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Input Bar */}
      <form onSubmit={handleSend} className="relative flex items-center gap-2 shrink-0">
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Ask AI Mentor about test performance, weak chapters, or request a tailored study plan..."
          className="flex-1 px-4 py-2.5 text-xs min-h-[40px]"
        />
        <Button type="submit" size="sm" className="px-4 gap-1.5 shrink-0">
          <span>Send</span>
          <Send className="w-3.5 h-3.5" />
        </Button>
      </form>
    </div>
  );
}

