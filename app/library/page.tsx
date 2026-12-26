"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import { UploadedDocument, DocumentChunkItem, ExamId, Subject } from "@/types";
import { EXAMINATIONS_LIST } from "@/mocks/examinations";
import { SUBJECTS } from "@/mocks/subjects";
import { documentService, examService } from "@/services";
import {
  UploadCloud,
  FileText,
  Search,
  CheckCircle2,
  Clock,
  Sparkles,
  Trash2,
  ExternalLink,
  AlertCircle,
  Zap,
  Share2,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function LibraryPage() {
  const {
    documents,
    addDocument,
    setDocuments,
    deleteDocument,
    selectedExamId,
    setSelectedExam,
  } = useAppStore();

  const [examSubjects, setExamSubjects] = useState<Subject[]>([]);
  const [filterSubjectId, setFilterSubjectId] = useState<string>("ALL");
  const [uploadSubjectId, setUploadSubjectId] = useState<string>("sub-phy");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDoc, setSelectedDoc] = useState<UploadedDocument | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStage, setUploadStage] = useState<string>("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);

  // Chunk search inside document detail modal
  const [chunkQuery, setChunkQuery] = useState("");
  const [chunkResults, setChunkResults] = useState<DocumentChunkItem[]>([]);
  const [isSearchingChunks, setIsSearchingChunks] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load exam-specific subjects whenever selectedExamId changes
  useEffect(() => {
    let active = true;
    examService
      .getSubjects(selectedExamId)
      .then((subs: Subject[]) => {
        if (!active) return;
        const list =
          Array.isArray(subs) && subs.length > 0
            ? subs
            : SUBJECTS.filter(
                (s) =>
                  s.examId === selectedExamId ||
                  (selectedExamId === "jee-adv" && s.examId === "jee-main")
              );
        setExamSubjects(list);
        setFilterSubjectId("ALL");
        if (list.length > 0) {
          setUploadSubjectId(list[0].id);
        }
      })
      .catch(() => {
        if (!active) return;
        const fallback = SUBJECTS.filter(
          (s) =>
            s.examId === selectedExamId ||
            (selectedExamId === "jee-adv" && s.examId === "jee-main")
        );
        setExamSubjects(fallback);
        setFilterSubjectId("ALL");
        if (fallback.length > 0) setUploadSubjectId(fallback[0].id);
      });
    return () => {
      active = false;
    };
  }, [selectedExamId]);

  // Fetch centrally shared compatible documents for active exam & subject filter
  useEffect(() => {
    let active = true;
    setIsLoadingDocs(true);
    documentService
      .getAll(selectedExamId, filterSubjectId === "ALL" ? undefined : filterSubjectId)
      .then((backendDocs) => {
        if (active && Array.isArray(backendDocs)) {
          setDocuments(backendDocs);
        }
      })
      .catch((err) => {
        console.warn("Could not sync documents from backend:", err);
      })
      .finally(() => {
        if (active) setIsLoadingDocs(false);
      });
    return () => {
      active = false;
    };
  }, [selectedExamId, filterSubjectId, setDocuments]);

  const handleTriggerUpload = () => {
    setUploadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    try {
      await documentService.delete(docId);
      deleteDocument(docId);
      if (selectedDoc?.id === docId) setSelectedDoc(null);
    } catch (err: any) {
      setUploadError(err?.message || "Failed to delete document.");
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);
    setIsUploading(true);
    setUploadStage("Uploading");
    setUploadProgress(30);

    try {
      setTimeout(() => {
        setUploadStage("Processing & Indexing (PyMuPDF / OCR / Embeddings)");
        setUploadProgress(70);
      }, 250);

      const uploadedDoc = await documentService.upload(file, selectedExamId, uploadSubjectId);
      setUploadProgress(100);
      setUploadStage(uploadedDoc.status === "FAILED" ? "Failed" : "Completed");
      addDocument(uploadedDoc);

      if (uploadedDoc.status === "FAILED") {
        setUploadError(uploadedDoc.errorMessage || "PDF text extraction failed.");
      }
    } catch (err: any) {
      setUploadError(err?.message || "Failed to upload and process PDF.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleSearchChunks = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedDoc) return;
    setIsSearchingChunks(true);
    try {
      const items = await documentService.searchChunks(selectedDoc.id, chunkQuery.trim());
      setChunkResults(Array.isArray(items) ? items : []);
    } catch {
      setChunkResults([]);
    } finally {
      setIsSearchingChunks(false);
    }
  };

  useEffect(() => {
    if (selectedDoc) {
      setChunkQuery("");
      documentService
        .searchChunks(selectedDoc.id, "")
        .then((items) => setChunkResults(Array.isArray(items) ? items : []))
        .catch(() => setChunkResults([]));
    } else {
      setChunkResults([]);
    }
  }, [selectedDoc]);

  const filteredDocs = useMemo(() => {
    return documents.filter(
      (doc) =>
        doc.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        doc.fileName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (doc.subjectName || "").toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [documents, searchTerm]);

  const examNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    EXAMINATIONS_LIST.forEach((ex) => {
      map[ex.id] = ex.shortName;
    });
    return map;
  }, []);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-8">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-[26px] font-semibold tracking-tight text-foreground">
              Central Study Material Library
            </h1>
            <Badge variant="purple" className="text-[11px]">
              Shared Across Compatible Exams
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Upload PDFs once. PrepIQ extracts chapters, topics, OCR text, and RAG embeddings and shares them across every compatible exam.
          </p>
        </div>

        {/* Upload Bar: Subject Selector + PDF Upload */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Subject for uploaded PDF"
            value={uploadSubjectId}
            onChange={(e) => setUploadSubjectId(e.target.value)}
            className="text-xs px-3 py-2 min-h-[40px]"
            disabled={isUploading}
          >
            {examSubjects.map((s) => (
              <option key={s.id} value={s.id}>
                Subject: {s.name}
              </option>
            ))}
          </select>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf"
            id="file-upload"
            onChange={handleFileUpload}
            className="hidden"
            disabled={isUploading}
          />
          <Button
            type="button"
            onClick={handleTriggerUpload}
            disabled={isUploading}
            className="gap-2 cursor-pointer text-xs min-h-[40px]"
          >
            <UploadCloud className="w-4 h-4" />
            <span>
              {isUploading ? `${uploadStage} (${uploadProgress}%)...` : "Upload PDF Study Material"}
            </span>
          </Button>
        </div>
      </div>

      {/* Central Architecture & Subject Compatibility Info Banner */}
      <div className="p-3.5 rounded-[16px] bg-[rgba(172,200,220,0.14)] border border-[rgba(172,200,220,0.3)] flex items-start gap-3 text-xs text-[#FFFAF5]">
        <Share2 className="w-4 h-4 text-[#ACC8DC] shrink-0 mt-0.5" />
        <div>
          <strong className="font-semibold text-[#ACC8DC]">Central Shared Library:</strong>{" "}
          Physics &amp; Chemistry PDFs are automatically shared across JEE Main, JEE Advanced, COMEDK, MHT-CET &amp; NEET UG; Mathematics across JEE Main, JEE Advanced, COMEDK &amp; MHT-CET (excluded from NEET); Biology across MHT-CET &amp; NEET UG; and GATE CSE subjects stay scoped to GATE CSE.
        </div>
      </div>

      {/* Upload / Extraction Error Alert */}
      {uploadError && (
        <div className="p-3.5 rounded-[16px] bg-[rgba(255,173,160,0.14)] border border-[rgba(255,173,160,0.35)] flex items-start gap-3 text-xs text-[#FFADA0]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1">
            <strong className="font-semibold">Document Error:</strong> {uploadError}
          </div>
        </div>
      )}

      {/* Upload Progress Indicator */}
      {isUploading && (
        <Card className="p-4 space-y-2">
          <div className="flex justify-between text-xs text-[#FFD47C] font-medium">
            <span>{uploadStage}...</span>
            <span className="tabular-nums">{uploadProgress}%</span>
          </div>
          <Progress value={uploadProgress} className="h-2" />
        </Card>
      )}

      {/* Exam Switcher + Subject Filter + Search */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div className="md:col-span-3">
          <select
            aria-label="Active Examination Filter"
            value={selectedExamId}
            onChange={(e) => setSelectedExam(e.target.value as ExamId)}
            className="w-full text-xs px-3 py-2 min-h-[40px] font-medium"
          >
            {EXAMINATIONS_LIST.map((exam) => (
              <option key={exam.id} value={exam.id}>
                Exam: {exam.shortName}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <select
            aria-label="Subject Filter"
            value={filterSubjectId}
            onChange={(e) => setFilterSubjectId(e.target.value)}
            className="w-full text-xs px-3 py-2 min-h-[40px]"
          >
            <option value="ALL">All Compatible Subjects ({examSubjects.length})</option>
            {examSubjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-4 relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search compatible PDFs..."
            className="w-full pl-9 pr-3 py-2 text-xs min-h-[40px]"
          />
        </div>

        <div className="md:col-span-2 text-right text-xs text-muted-foreground tabular-nums">
          {isLoadingDocs
            ? "Syncing..."
            : `${filteredDocs.length} ${filteredDocs.length === 1 ? "Document" : "Documents"}`}
        </div>
      </div>

      {/* Empty State */}
      {!isLoadingDocs && filteredDocs.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <BookOpen className="w-8 h-8 text-[#FFD47C] mx-auto" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-foreground">
              No Compatible PDFs Found for {examNameMap[selectedExamId] || selectedExamId}
            </h3>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Upload a PDF study material for any supported subject above, or switch examinations to inspect shared subject materials.
            </p>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDocs.map((doc) => {
            const isProcessing = doc.status === "PROCESSING" || doc.status === "UPLOADING";
            const isFailed = doc.status === "FAILED";

            return (
              <Card key={doc.id} className="flex flex-col justify-between coffee-interactive-lift">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-9 h-9 rounded-full coffee-grad-blue text-[#FFFAF5] flex items-center justify-center shrink-0 border border-[rgba(255,240,226,0.22)]">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                      <Badge variant="info" className="text-[11px]">
                        {doc.subjectName || doc.canonicalSubjectId || "Study Material"}
                      </Badge>
                      {doc.ocrUsed && (
                        <Badge variant="purple" className="text-[11px]">
                          OCR
                        </Badge>
                      )}
                      {doc.status === "COMPLETED" ? (
                        <Badge variant="success" className="text-[11px] gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Completed</span>
                        </Badge>
                      ) : isFailed ? (
                        <Badge variant="destructive" className="text-[11px] gap-1">
                          <AlertCircle className="w-3 h-3" />
                          <span>Failed</span>
                        </Badge>
                      ) : (
                        <Badge variant="warning" className="text-[11px] gap-1">
                          <Clock className="w-3 h-3 animate-spin" />
                          <span>{doc.status}</span>
                        </Badge>
                      )}
                    </div>
                  </div>
                  <CardTitle className="text-[15px] font-semibold mt-2 line-clamp-1">
                    {doc.title}
                  </CardTitle>
                  <p className="text-[11px] text-muted-foreground truncate">{doc.fileName}</p>
                </CardHeader>

                <CardContent className="space-y-3 pt-0">
                  {isProcessing ? (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[11px] text-muted-foreground">
                        <span>Extracting Chapters, Topics &amp; Embeddings...</span>
                        <span className="tabular-nums">{doc.processingProgress}%</span>
                      </div>
                      <Progress value={doc.processingProgress} className="h-1.5" />
                    </div>
                  ) : isFailed ? (
                    <div className="p-2.5 rounded-[12px] bg-[rgba(255,173,160,0.12)] border border-[rgba(255,173,160,0.3)] text-[11px] text-[#FFADA0]">
                      {doc.errorMessage || "Could not extract text from this PDF."}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t border-[rgba(255,240,226,0.12)] tabular-nums">
                        <span>
                          Size: <strong className="text-foreground">{doc.fileSize}</strong>
                        </span>
                        <span>
                          Pages: <strong className="text-foreground">{doc.pageCount || "-"}</strong>
                        </span>
                        <span>
                          Chapters:{" "}
                          <strong className="text-[#FFD47C]">{doc.extractedChapters.length}</strong>
                        </span>
                      </div>

                      {/* Compatible Examinations Badges */}
                      {doc.compatibleExamIds && doc.compatibleExamIds.length > 0 && (
                        <div className="space-y-1">
                          <span className="text-[10.5px] font-semibold text-muted-foreground uppercase tracking-wider block">
                            Shared Across Exams
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {doc.compatibleExamIds.map((exId) => (
                              <span
                                key={exId}
                                className={`text-[10.5px] px-2 py-0.5 rounded-full border ${
                                  exId === selectedExamId
                                    ? "bg-[rgba(200,232,158,0.18)] border-[#C8E89E] text-[#C8E89E] font-semibold"
                                    : "bg-[rgba(255,240,226,0.06)] border-[rgba(255,240,226,0.14)] text-[#E0D3C8]"
                                }`}
                              >
                                {examNameMap[exId] || exId.toUpperCase()}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Extracted Chapters Preview */}
                      <div className="p-2.5 rounded-[12px] bg-[rgba(255,240,226,0.06)] space-y-1.5">
                        <span className="text-[11px] font-semibold text-muted-foreground block">
                          Extracted Chapters ({doc.chunkCount || 0} RAG Chunks)
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {doc.extractedChapters.slice(0, 2).map((c) => (
                            <span
                              key={c.id}
                              className="text-[11px] bg-[rgba(255,240,226,0.08)] px-2 py-0.5 rounded-full border border-[rgba(255,240,226,0.14)] text-foreground truncate max-w-[200px]"
                            >
                              {c.name}
                            </span>
                          ))}
                          {doc.extractedChapters.length > 2 && (
                            <span className="text-[11px] text-muted-foreground px-1 py-0.5">
                              +{doc.extractedChapters.length - 2} more
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-[rgba(255,240,226,0.12)]">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedDoc(doc)}
                      className="text-xs h-7 px-2 text-[#FFD47C] hover:text-[#FFFAF5] gap-1"
                    >
                      <span>View &amp; Search</span>
                      <ExternalLink className="w-3 h-3" />
                    </Button>

                    <div className="flex items-center gap-1">
                      {doc.status === "COMPLETED" && (
                        <Link
                          href={`/pyqs?mode=generate&doc=${doc.id}&exam=${selectedExamId}&subject=${doc.subjectId}`}
                        >
                          <Button size="sm" variant="outline" className="text-xs h-7 px-2.5 gap-1">
                            <Zap className="w-3 h-3 text-[#FFD47C]" />
                            <span>Generate MCQs</span>
                          </Button>
                        </Link>
                      )}

                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDeleteDocument(doc.id)}
                        className="h-7 w-7 text-muted-foreground hover:text-[#FFADA0]"
                        title="Delete document"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Document Detail & Semantic Content Search Modal */}
      {selectedDoc && (
        <Dialog open={!!selectedDoc} onOpenChange={() => setSelectedDoc(null)}>
          <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-[17px] font-semibold flex items-center gap-2 pr-6">
                <FileText className="w-5 h-5 text-[#FFD47C]" />
                <span>{selectedDoc.title}</span>
              </DialogTitle>
              <p className="text-xs text-muted-foreground">{selectedDoc.sourceNotes}</p>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] rounded-[14px] text-xs">
                <div>
                  <span className="text-[11px] text-muted-foreground block">Subject</span>
                  <strong className="text-foreground">{selectedDoc.subjectName || "Study Material"}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground block">Pages / Size</span>
                  <strong className="tabular-nums text-foreground">
                    {selectedDoc.pageCount || "-"}p · {selectedDoc.fileSize}
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground block">RAG Index</span>
                  <strong className="tabular-nums text-[#FFD47C]">
                    {selectedDoc.chunkCount || 0} Chunks
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground block">Status</span>
                  <span
                    className={`font-semibold flex items-center gap-1 ${
                      selectedDoc.status === "COMPLETED" ? "text-[#C8E89E]" : "text-[#FFADA0]"
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {selectedDoc.status}
                  </span>
                </div>
              </div>

              {/* Semantic Search inside PDF Chunks */}
              {selectedDoc.status === "COMPLETED" && (
                <div className="space-y-2.5 p-3.5 rounded-[14px] border border-[rgba(255,240,226,0.14)] bg-[rgba(255,240,226,0.04)]">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FFD47C] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Semantic Search Over Extracted PDF Content</span>
                  </h4>
                  <form onSubmit={handleSearchChunks} className="flex gap-2">
                    <input
                      type="text"
                      value={chunkQuery}
                      onChange={(e) => setChunkQuery(e.target.value)}
                      placeholder="Search formulas, laws, definitions, or topics in this PDF..."
                      className="flex-1 text-xs px-3 py-2 min-h-[38px]"
                    />
                    <Button type="submit" size="sm" disabled={isSearchingChunks} className="text-xs">
                      {isSearchingChunks ? "Searching..." : "Search"}
                    </Button>
                  </form>

                  {chunkResults.length > 0 && (
                    <div className="space-y-2 max-h-52 overflow-y-auto pt-1">
                      {chunkResults.map((chunk) => (
                        <div
                          key={chunk.id}
                          className="p-2.5 rounded-[10px] bg-[rgba(255,240,226,0.05)] border border-[rgba(255,240,226,0.12)] text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between text-[11px] text-[#FFD47C]">
                            <span className="font-semibold truncate">
                              {chunk.chapterTitle} {chunk.topicName ? `· ${chunk.topicName}` : ""}
                            </span>
                            <span className="tabular-nums shrink-0 ml-2">
                              Page {chunk.pageNumber}
                              {chunk.isMcqBlock ? " · Existing MCQ" : ""}
                            </span>
                          </div>
                          <p className="text-[#E0D3C8] text-[11.5px] leading-relaxed line-clamp-3">
                            {chunk.text}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Extracted Chapters & Topics */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Extracted Chapters &amp; Topics ({selectedDoc.extractedChapters.length})
                </h4>

                <div className="space-y-2.5">
                  {selectedDoc.extractedChapters.map((chap) => (
                    <div
                      key={chap.id}
                      className="p-3 rounded-[14px] border border-[rgba(255,240,226,0.14)] bg-[rgba(255,240,226,0.06)] space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{chap.name}</span>
                        <span className="text-[11px] tabular-nums text-[#FFD47C] bg-[rgba(255,212,124,0.14)] px-2.5 py-0.5 rounded-full">
                          ~{chap.estimatedQuestions} Questions
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {chap.keyConcepts.map((concept, idx) => (
                          <span
                            key={idx}
                            className="text-[11px] bg-[rgba(255,240,226,0.1)] text-[#E0D3C8] px-2.5 py-0.5 rounded-full"
                          >
                            {concept}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[rgba(255,240,226,0.14)]">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedDoc(null)}
                  className="text-xs"
                >
                  Close
                </Button>
                {selectedDoc.status === "COMPLETED" && (
                  <Link
                    href={`/pyqs?mode=generate&doc=${selectedDoc.id}&exam=${selectedExamId}&subject=${selectedDoc.subjectId}`}
                  >
                    <Button size="sm" className="gap-1.5 text-xs">
                      <Zap className="w-3.5 h-3.5" />
                      <span>Generate MCQs from this PDF</span>
                    </Button>
                  </Link>
                )}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
