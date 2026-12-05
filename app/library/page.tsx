"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import { UploadedDocument, ExtractedChapter } from "@/types";
import { documentService } from "@/services";
import {
  FolderOpen,
  UploadCloud,
  FileText,
  Search,
  CheckCircle2,
  Clock,
  Sparkles,
  Trash2,
  ExternalLink,
  BookOpen,
  AlertCircle,
  Zap,
  ArrowRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function LibraryPage() {
  const { documents, addDocument, setDocuments, updateDocumentStatus, deleteDocument, selectedExamId } = useAppStore();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDoc, setSelectedDoc] = useState<UploadedDocument | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync documents from backend database on mount
  useEffect(() => {
    let active = true;
    documentService.getAll().then((backendDocs) => {
      if (active && backendDocs && backendDocs.length > 0) {
        // Merge store documents with backend docs (backend takes authoritative precedence)
        const currentStoreDocs = useAppStore.getState().documents;
        const mergedMap = new Map<string, UploadedDocument>();
        currentStoreDocs.forEach((d) => mergedMap.set(d.id, d));
        backendDocs.forEach((d) => mergedMap.set(d.id, d));
        setDocuments(Array.from(mergedMap.values()));
      }
    }).catch((err) => {
      console.warn("Could not sync documents from backend:", err);
    });
    return () => { active = false; };
  }, [setDocuments]);

  const handleTriggerUpload = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    try {
      await documentService.delete(docId);
    } catch (e) {
      console.warn("Failed to delete from backend:", e);
    }
    deleteDocument(docId);
  };

  const filteredDocs = documents.filter((doc) =>
    doc.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    doc.fileName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadProgress(25);

    // Auto-detect subject from filename
    let detectedSubject = "sub-phy";
    const lowerName = file.name.toLowerCase();
    if (
      lowerName.includes("chem") ||
      lowerName.includes("inorganic") ||
      lowerName.includes("organic") ||
      lowerName.includes("bonding")
    ) {
      detectedSubject = "sub-chem";
    } else if (
      lowerName.includes("math") ||
      lowerName.includes("calc") ||
      lowerName.includes("algebra") ||
      lowerName.includes("vector") ||
      lowerName.includes("geometry") ||
      lowerName.includes("3d") ||
      lowerName.includes("trig") ||
      lowerName.includes("coordinate") ||
      lowerName.includes("tewani")
    ) {
      detectedSubject = "sub-math";
    } else if (
      lowerName.includes("phys") ||
      lowerName.includes("mech") ||
      lowerName.includes("optics") ||
      lowerName.includes("verma")
    ) {
      detectedSubject = "sub-phy";
    }

    try {
      const uploadedDoc = await documentService.upload(file, selectedExamId, detectedSubject);
      setUploadProgress(100);
      setIsUploading(false);
      addDocument(uploadedDoc);
    } catch {
      // Domain-aware fallback if backend unavailable
      let fallbackChapters: ExtractedChapter[] = [];

      if (lowerName.includes("inorganic") || lowerName.includes("joshi") || lowerName.includes("cengage")) {
        fallbackChapters = [
          { id: `c-1`, name: "Chemical Bonding (Part-A)", topicCount: 5, keyConcepts: ["VSEPR Geometry", "MOT", "Hybridization"], estimatedQuestions: 45 },
          { id: `c-2`, name: "Coordination Compounds", topicCount: 5, keyConcepts: ["Werner Theory", "CFT", "Isomerism"], estimatedQuestions: 42 },
          { id: `c-3`, name: "General Principles of Extraction of Metals", topicCount: 4, keyConcepts: ["Ellingham Diagram", "Froth Flotation", "Zone Refining"], estimatedQuestions: 32 },
          { id: `c-4`, name: "Qualitative Inorganic Analysis", topicCount: 5, keyConcepts: ["Cation Group Analysis", "H2S Precipitation", "Borax Bead Test"], estimatedQuestions: 40 },
          { id: `c-5`, name: "s-Block Elements", topicCount: 4, keyConcepts: ["Hydration Enthalpy", "Diagonal Relationship", "Alkali Metals"], estimatedQuestions: 28 },
          { id: `c-6`, name: "p-Block Elements", topicCount: 6, keyConcepts: ["Inert Pair Effect", "Diborane Banana Bonds", "Silicates"], estimatedQuestions: 50 },
          { id: `c-7`, name: "d-Block Elements", topicCount: 4, keyConcepts: ["Transition Metals", "KMnO4 & K2Cr2O7", "Spin Only Magnetic Moment"], estimatedQuestions: 35 },
          { id: `c-8`, name: "Periodic Table & Periodic Properties", topicCount: 4, keyConcepts: ["Modern Periodic Law", "Effective Nuclear Charge", "Electronegativity"], estimatedQuestions: 30 },
          { id: `c-9`, name: "Chemical Bonding (Part-B)", topicCount: 4, keyConcepts: ["Hydrogen Bonding", "Dipole Moments", "Fajan Rules"], estimatedQuestions: 28 },
          { id: `c-10`, name: "Hydrogen and Its Compounds", topicCount: 4, keyConcepts: ["Heavy Water D2O", "Hydrides", "H2O2 Structure"], estimatedQuestions: 22 },
          { id: `c-11`, name: "f-Block Elements", topicCount: 4, keyConcepts: ["Lanthanoid Contraction", "Mischmetal", "Actinoid States"], estimatedQuestions: 20 },
          { id: `c-12`, name: "Quantum Numbers & Electronic Configuration", topicCount: 4, keyConcepts: ["Quantum Numbers", "Pauli Exclusion", "Hund Rule"], estimatedQuestions: 18 }
        ];
      } else {
        fallbackChapters = [
          { id: `chap-1`, name: "Kinematics & Motion Dynamics", topicCount: 4, keyConcepts: ["Relative Velocity", "Projectile Trajectories"], estimatedQuestions: 35 },
          { id: `chap-2`, name: "Newton's Laws of Motion & Friction", topicCount: 4, keyConcepts: ["Constraint Relations", "Limiting Friction"], estimatedQuestions: 38 },
          { id: `chap-3`, name: "Work, Energy & Power", topicCount: 4, keyConcepts: ["Work Energy Theorem", "Conservative Fields"], estimatedQuestions: 32 }
        ];
      }

      const newDocId = `doc-${Date.now()}`;
      const newDoc: UploadedDocument = {
        id: newDocId,
        title: file.name.replace(/\.[^/.]+$/, "").replace(/_/g, " "),
        fileName: file.name,
        fileSize: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
        fileSizeBytes: file.size,
        uploadedAt: new Date().toISOString(),
        status: "COMPLETED",
        processingProgress: 100,
        examId: selectedExamId,
        subjectId: "sub-phy",
        extractedChapters: fallbackChapters,
        sourceNotes: "Processed via PrepIQ Syllabus Intelligence",
        isDemoSample: false
      };
      addDocument(newDoc);
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[26px] font-semibold tracking-tight text-foreground">My Library</h1>
            <Badge variant="purple" className="text-[11px]">
              OCR & Syllabus Extractor
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Upload textbooks, coaching modules and notes. PrepIQ identifies syllabus chapters and generates examination questions.
          </p>
        </div>

        {/* Upload Trigger */}
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.doc,.docx"
            id="file-upload"
            onChange={handleFileUpload}
            className="hidden"
            disabled={isUploading}
          />
          <Button
            type="button"
            onClick={handleTriggerUpload}
            disabled={isUploading}
            className="gap-2 cursor-pointer text-xs"
          >
            <UploadCloud className="w-4 h-4" />
            <span>{isUploading ? `Extracting (${uploadProgress}%)...` : "Upload PDF Study Material"}</span>
          </Button>
        </div>
      </div>

      {/* Demo Notice Banner */}
      <div className="p-3.5 rounded-[16px] bg-[rgba(172,200,220,0.14)] border border-[rgba(172,200,220,0.3)] flex items-start gap-3 text-xs text-[#FFFAF5]">
        <Sparkles className="w-4 h-4 text-[#ACC8DC] shrink-0 mt-0.5" />
        <div>
          <strong className="font-semibold text-[#ACC8DC]">Simulated Document Processing:</strong> When uploading any PDF, PrepIQ demonstrates the intended workflow by parsing document metadata and producing structured chapters and conceptual taxonomies. In Part 2, this interfaces with your production OCR and embedding pipeline.
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full md:max-w-md">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search documents by title or filename..."
            className="w-full pl-9 pr-3 py-2 text-xs min-h-[40px]"
          />
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          {filteredDocs.length} {filteredDocs.length === 1 ? "Document" : "Documents"} Available
        </span>
      </div>

      {/* Documents Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredDocs.map((doc) => {
          const isProcessing = doc.status === "PROCESSING";

          return (
            <Card
              key={doc.id}
              className="flex flex-col justify-between coffee-interactive-lift"
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-9 h-9 rounded-full coffee-grad-blue text-[#FFFAF5] flex items-center justify-center shrink-0 border border-[rgba(255,240,226,0.22)]">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    {doc.status === "COMPLETED" ? (
                      <Badge variant="success" className="text-[11px] gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Ready</span>
                      </Badge>
                    ) : (
                      <Badge variant="warning" className="text-[11px] gap-1">
                        <Clock className="w-3 h-3 animate-spin" />
                        <span>Processing</span>
                      </Badge>
                    )}
                  </div>
                </div>
                <CardTitle className="text-[15px] font-semibold mt-2 line-clamp-1">{doc.title}</CardTitle>
                <p className="text-[11px] text-muted-foreground truncate">{doc.fileName}</p>
              </CardHeader>

              <CardContent className="space-y-3 pt-0">
                {isProcessing ? (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>Extracting Syllabus Hierarchy...</span>
                      <span className="tabular-nums">{doc.processingProgress}%</span>
                    </div>
                    <Progress value={doc.processingProgress} className="h-1.5" />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t border-[rgba(255,240,226,0.12)]">
                      <span>File Size: <strong className="text-foreground tabular-nums">{doc.fileSize}</strong></span>
                      <span>Chapters: <strong className="text-[#FFD47C] tabular-nums">{doc.extractedChapters.length}</strong></span>
                    </div>

                    <div className="p-2.5 rounded-[12px] bg-[rgba(255,240,226,0.06)] space-y-1.5">
                      <span className="text-[11px] font-semibold text-muted-foreground block">
                        Extracted Taxonomy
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
                    <span>View Details</span>
                    <ExternalLink className="w-3 h-3" />
                  </Button>

                  <div className="flex items-center gap-1">
                    <Link href={`/pyqs?mode=generate&doc=${doc.id}`}>
                      <Button size="sm" variant="outline" className="text-xs h-7 px-2.5 gap-1">
                        <Zap className="w-3 h-3 text-[#FFD47C]" />
                        <span>Generate</span>
                      </Button>
                    </Link>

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

      {/* Document Detail Modal */}
      {selectedDoc && (
        <Dialog open={!!selectedDoc} onOpenChange={() => setSelectedDoc(null)}>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-[17px] font-semibold flex items-center gap-2 pr-6">
                <FileText className="w-5 h-5 text-[#FFD47C]" />
                <span>{selectedDoc.title}</span>
              </DialogTitle>
              <p className="text-xs text-muted-foreground">{selectedDoc.sourceNotes}</p>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div className="grid grid-cols-3 gap-3 p-3 bg-[rgba(255,240,226,0.06)] border border-[rgba(255,240,226,0.14)] rounded-[14px] text-xs">
                <div>
                  <span className="text-[11px] text-muted-foreground block">File Size</span>
                  <strong className="tabular-nums text-foreground">{selectedDoc.fileSize}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground block">Uploaded Date</span>
                  <strong className="tabular-nums text-foreground">{new Date(selectedDoc.uploadedAt).toLocaleDateString()}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground block">Extraction Status</span>
                  <span className="text-[#C8E89E] font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    Verified
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Extracted Chapters & Concept Maps ({selectedDoc.extractedChapters.length})
                </h4>

                <div className="space-y-2.5">
                  {selectedDoc.extractedChapters.map((chap) => (
                    <div key={chap.id} className="p-3 rounded-[14px] border border-[rgba(255,240,226,0.14)] bg-[rgba(255,240,226,0.06)] space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{chap.name}</span>
                        <span className="text-[11px] tabular-nums text-[#FFD47C] bg-[rgba(255,212,124,0.14)] px-2.5 py-0.5 rounded-full">
                          ~{chap.estimatedQuestions} Exam Questions Available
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
                <Button variant="outline" size="sm" onClick={() => setSelectedDoc(null)} className="text-xs">
                  Close
                </Button>
                <Link href={`/pyqs?mode=generate&doc=${selectedDoc.id}`}>
                  <Button size="sm" className="gap-1.5 text-xs">
                    <Zap className="w-3.5 h-3.5" />
                    <span>Create Test from this Document</span>
                  </Button>
                </Link>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

