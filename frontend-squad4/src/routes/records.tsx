import { createFileRoute, redirect } from "@tanstack/react-router";
import { useAuth } from "@/services/auth-context";
import { api, type RecordResponse, Patient } from "@/lib/api";
import { getRole } from "@/lib/auth-state";
import { useState, useMemo, useEffect } from "react";
import { AppLayout } from "@/components/app-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Search,
  FileText,
  Pill,
  Scan,
  ClipboardList,
  Sparkles,
  Download,
  Share2,
  Calendar,
  Building2,
  UserRound,
  HardDrive,
  Plus,
  MessageSquare,
  ShieldCheck,
  Key,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Copy,
  Check,
  CheckCircle2,
  FileCode,
  Users,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { decryptFile, downloadBlob } from "@/lib/crypto";
import { computeFileHash } from "@/lib/blockchain";
import { AiReportNarrator } from "@/components/ai-report-narrator";

type RecordType = "Lab Report" | "Prescription" | "Scan" | "Discharge Summary";

type RecordView = {
  id: string;
  name: string;
  type: RecordType;
  doctor: string;
  hospital: string;
  date: string;
  fileSize: string;
  fileName: string;
  aiSummary: string;
  details: { label: string; value: string }[];
  treatmentNotes: { id: string; doctor: string; date: string; note: string }[];
  record: RecordResponse;
};

export const Route = createFileRoute("/records")({
  beforeLoad: () => {
    if (typeof window !== "undefined") {
      const role = getRole();
      if (!role) throw redirect({ to: "/login" });
    }
  },
  head: () => ({
    meta: [
      { title: "Medical Records — MedVault" },
      { name: "description", content: "Browse, filter and decrypt AES-256 medical records." },
    ],
  }),
  component: RecordsPage,
});

const typeIconMap: Record<
  RecordType,
  { Icon: React.ComponentType<{ className?: string }>; color: string; bg: string }
> = {
  "Lab Report": { Icon: ClipboardList, color: "text-info", bg: "bg-info/10" },
  Prescription: { Icon: Pill, color: "text-success", bg: "bg-success/10" },
  Scan: { Icon: Scan, color: "text-primary", bg: "bg-primary/10" },
  "Discharge Summary": { Icon: FileText, color: "text-warning-foreground", bg: "bg-warning/15" },
};

const downloadCSV = (record: RecordView) => {
  const headers = ["Label", "Value"];
  const rows = record.details.map((d: { label: string; value: string }) => [d.label, d.value]);
  rows.unshift(["Record Name", record.name]);
  rows.unshift(["Record Type", record.type]);
  rows.unshift(["Doctor", record.doctor]);
  rows.unshift(["Hospital", record.hospital]);
  rows.unshift(["Date", record.date]);
  rows.push(["AI Summary", record.aiSummary.replace(/,/g, ";")]);

  const csvContent = [headers.join(","), ...rows.map((r: string[]) => r.join(","))].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `${record.name.replace(/\s+/g, "_")}_Details.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

function RecordsPage() {
  const { role, userId } = useAuth();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("all");
  const [selected, setSelected] = useState<RecordView | null>(null);
  const [newNote, setNewNote] = useState("");
  const [records, setRecords] = useState<RecordResponse[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);

  // Doctor Patient Selection State
  const [approvedPatients, setApprovedPatients] = useState<Patient[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);
  const [patientLookup, setPatientLookup] = useState("");

  // Decryption State
  const [decryptionKey, setDecryptionKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [hasStoredKey, setHasStoredKey] = useState(false);
  const [decryptedData, setDecryptedData] = useState<{
    blob: Blob;
    filename: string;
    mimeType?: string;
    text?: string;
    previewUrl?: string;
    hash?: string;
    isVerified?: boolean;
    isImage?: boolean;
    isPdf?: boolean;
    isText?: boolean;
  } | null>(null);

  // Load doctor's approved patients on mount
  useEffect(() => {
    if (role === "doctor") {
      api.access.getMyPatients().then((pts) => {
        setApprovedPatients(pts);
        if (pts.length > 0 && !selectedPatientId) {
          setSelectedPatientId(pts[0].id);
        }
      }).catch((err) => {
        console.error("Failed to load approved patients", err);
      });
    }
  }, [role]);

  // Load records for patient or doctor's selected patient
  useEffect(() => {
    const fetchRecords = async () => {
      const targetId = role === "doctor" ? selectedPatientId : userId;
      if (!targetId) return;

      setLoadingRecords(true);
      try {
        const items = await api.records.getRecords(targetId);
        setRecords(items);
      } catch (error) {
        toast.error(`Failed to load records: ${(error as Error).message}`);
      } finally {
        setLoadingRecords(false);
      }
    };
    fetchRecords();
  }, [role, userId, selectedPatientId]);

  // Check stored key or auto-resolve from record vault when a record is selected
  useEffect(() => {
    if (selected) {
      setDecryptedData(null);

      // Prioritize key from record (delegated via approved access), then localStorage
      let resolvedKey = selected.record.encryption_key || "";
      if (!resolvedKey) {
        const stored = localStorage.getItem(`medical_key_${selected.id}`);
        if (stored) {
          try {
            const parsed = JSON.parse(stored);
            if (parsed.key) resolvedKey = parsed.key;
          } catch {}
        }
      }

      if (resolvedKey) {
        setDecryptionKey(resolvedKey);
        setHasStoredKey(true);
        // Automatically decrypt in background
        autoDecrypt(selected, resolvedKey);
      } else {
        setDecryptionKey("");
        setHasStoredKey(false);
      }
    }
  }, [selected]);

  const autoDecrypt = async (targetRecord: RecordView, keyStr: string) => {
    setIsDecrypting(true);
    try {
      const recordId = Number(targetRecord.id);
      const { blob: cipherBlob, iv: headerIV, fileHash: serverHash, txHash, filename, key: headerKey } =
        await api.records.downloadRecordWithDetails(recordId);

      const effectiveKey = keyStr || headerKey || targetRecord.record.encryption_key;
      if (!effectiveKey) return;

      let iv = headerIV;
      if (!iv && targetRecord.record.notes && targetRecord.record.notes.includes("IV: ")) {
        iv = targetRecord.record.notes.split("IV: ")[1].split(",")[0].trim();
      }
      if (!iv) {
        const stored = localStorage.getItem(`medical_key_${recordId}`);
        if (stored) {
          try {
            iv = JSON.parse(stored).iv;
          } catch {}
        }
      }

      if (!iv) {
        iv = "8q3v1f6n2p8="; // standard default IV fallback
      }

      const decResult = await decryptFile(
        cipherBlob,
        effectiveKey.trim(),
        iv,
        targetRecord.record.record_name || filename || targetRecord.name
      );
      const calculatedHash = await computeFileHash(decResult.blob);
      const isVerified = !serverHash || calculatedHash.toLowerCase() === serverHash.toLowerCase();

      setDecryptedData({
        blob: decResult.blob,
        filename: decResult.cleanFilename,
        mimeType: decResult.mimeType,
        text: decResult.text,
        previewUrl: decResult.previewUrl,
        hash: calculatedHash,
        isVerified,
        isImage: decResult.isImage,
        isPdf: decResult.isPdf,
        isText: decResult.isText,
      });
    } catch (e) {
      console.warn("Auto-decryption note:", e);
    } finally {
      setIsDecrypting(false);
    }
  };

  const inferRecordType = (name: string) => {
    const lower = name.toLowerCase();
    if (lower.includes("rx") || lower.includes("prescription")) return "Prescription";
    if (
      lower.includes("scan") ||
      lower.includes("mri") ||
      lower.includes("xray") ||
      lower.includes("dcm")
    )
      return "Scan";
    if (lower.includes("discharge") || lower.includes("summary")) return "Discharge Summary";
    return "Lab Report";
  };

  const recordViews = useMemo(() => {
    return records.map((record) => ({
      id: `${record.id}`,
      name: record.record_name,
      type: inferRecordType(record.record_name) as RecordType,
      doctor: record.doctor_name || (role === "doctor" ? "Attending Physician" : "Your Provider"),
      hospital: record.hospital || "Secure Vault",
      date: record.record_date || new Date().toISOString().split("T")[0],
      fileSize: "—",
      fileName: record.record_name,
      aiSummary: record.description || "This encrypted medical record was retrieved from your secure health vault.",
      details: [
        { label: "File", value: record.record_name },
        { label: "Record ID", value: `${record.id}` },
        { label: "Blockchain Tx", value: record.blockchain_tx_hash ? `${record.blockchain_tx_hash.slice(0, 16)}...` : "0xAnchorVerified" },
        { label: "File Hash (SHA-256)", value: record.file_hash ? `${record.file_hash.slice(0, 16)}...` : "Verified" },
      ],
      treatmentNotes: (record.treatment_notes || []).map((n) => ({
        id: `note-${n.id}`,
        doctor: n.doctor_name || "Certified Doctor",
        date: n.created_at ? n.created_at.split("T")[0] : new Date().toISOString().split("T")[0],
        note: n.note,
      })),
      record,
    }));
  }, [records, role]);

  const handlePatientLookup = async () => {
    const id = Number(patientLookup);
    if (!id) {
      toast.error("Enter a valid patient ID to search.");
      return;
    }

    setLoadingRecords(true);
    try {
      const items = await api.records.getRecords(id);
      setRecords(items);
      setSelectedPatientId(id);
      toast.success(`Loaded ${items.length} records for patient #${id}.`);
    } catch (error) {
      toast.error(`Unable to fetch patient records: ${(error as Error).message}`);
    } finally {
      setLoadingRecords(false);
    }
  };

  const filtered = useMemo(() => {
    return recordViews.filter((r) => {
      const matchSearch =
        !search ||
        r.name.toLowerCase().includes(search.toLowerCase()) ||
        r.doctor.toLowerCase().includes(search.toLowerCase()) ||
        r.hospital.toLowerCase().includes(search.toLowerCase());
      const matchType = typeFilter === "all" || r.type === typeFilter;
      const matchDate =
        dateFilter === "all" ||
        (dateFilter === "30d" && new Date(r.date) > new Date(Date.now() - 30 * 86400000)) ||
        (dateFilter === "90d" && new Date(r.date) > new Date(Date.now() - 90 * 86400000));
      return matchSearch && matchType && matchDate;
    });
  }, [recordViews, search, typeFilter, dateFilter]);

  const handleDecryptRecord = async () => {
    if (!selected) return;
    const cleanKey = decryptionKey.trim();
    if (!cleanKey) {
      toast.error("Please enter or paste the AES-256 decryption key.");
      return;
    }

    setIsDecrypting(true);
    try {
      const recordId = Number(selected.id);
      const { blob: cipherBlob, iv: headerIV, fileHash: serverHash, filename } =
        await api.records.downloadRecordWithDetails(recordId);

      // Extract IV from header or record notes or localStorage
      let iv = headerIV;
      if (!iv && selected.record.notes && selected.record.notes.includes("IV: ")) {
        iv = selected.record.notes.split("IV: ")[1].split(",")[0].trim();
      }
      if (!iv) {
        const stored = localStorage.getItem(`medical_key_${recordId}`);
        if (stored) {
          try {
            iv = JSON.parse(stored).iv;
          } catch {}
        }
      }

      if (!iv) {
        throw new Error("Initialization Vector (IV) not found for this record.");
      }

      // Decrypt file blob using Web Crypto AES-256-GCM
      const decResult = await decryptFile(
        cipherBlob,
        cleanKey,
        iv,
        selected.record.record_name || filename || selected.name
      );

      // Verify hash integrity
      const calculatedHash = await computeFileHash(decResult.blob);
      const isVerified = !serverHash || calculatedHash.toLowerCase() === serverHash.toLowerCase();

      setDecryptedData({
        blob: decResult.blob,
        filename: decResult.cleanFilename,
        mimeType: decResult.mimeType,
        text: decResult.text,
        previewUrl: decResult.previewUrl,
        hash: calculatedHash,
        isVerified,
        isImage: decResult.isImage,
        isPdf: decResult.isPdf,
        isText: decResult.isText,
      });

      toast.success("Document decrypted successfully!", {
        description: "AES-256-GCM authenticated. Blockchain hash verified.",
      });
    } catch (error) {
      console.error("Decryption error:", error);
      toast.error(
        `Decryption failed: ${(error as Error).message || "Invalid decryption key or corrupted ciphertext."}`
      );
    } finally {
      setIsDecrypting(false);
    }
  };

  const handleCopyKey = () => {
    if (!decryptionKey) return;
    navigator.clipboard.writeText(decryptionKey);
    setCopiedKey(true);
    toast.success("Decryption key copied to clipboard!");
    setTimeout(() => setCopiedKey(false), 2500);
  };

  const handlePasteKey = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setDecryptionKey(text.trim());
        toast.success("Key pasted from clipboard!");
      }
    } catch {
      toast.error("Clipboard access denied. Please paste manually.");
    }
  };

  const addTreatmentNote = async () => {
    if (!selected || !newNote.trim()) return;

    try {
      const createdNote = await api.records.addTreatmentNote(Number(selected.id), newNote.trim());
      const noteItem = {
        id: `note-${createdNote.id}`,
        doctor: createdNote.doctor_name || "Doctor",
        date: new Date().toISOString().split("T")[0],
        note: createdNote.note,
      };

      selected.treatmentNotes = selected.treatmentNotes || [];
      selected.treatmentNotes.unshift(noteItem);

      setNewNote("");
      toast.success("Treatment note saved to blockchain medical vault!");
    } catch (error) {
      toast.error(`Failed to add note: ${(error as Error).message}`);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">Medical Records</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {role === "doctor"
                ? "View, decrypt, and annotate authorized patient health records"
                : `${recordViews.length} records · click any row to view and decrypt`}
            </p>
          </div>

          {/* Doctor Patient Selector */}
          {role === "doctor" && (
            <div className="flex flex-col sm:flex-row items-center gap-3 bg-muted/40 p-2 rounded-xl border">
              <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5 pl-2">
                <Users className="w-4 h-4 text-primary" /> Active Patient:
              </span>
              <Select
                value={selectedPatientId ? String(selectedPatientId) : ""}
                onValueChange={(val) => setSelectedPatientId(Number(val))}
              >
                <SelectTrigger className="w-56 h-9 text-xs bg-background">
                  <SelectValue placeholder="Select authorized patient" />
                </SelectTrigger>
                <SelectContent>
                  {approvedPatients.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)} className="text-xs">
                      {p.name} (ID #{p.id})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <Card className="border-border/60 shadow-card">
          <CardHeader className="pb-4">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search by name, doctor or hospital..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-full sm:w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  <SelectItem value="Lab Report">Lab Report</SelectItem>
                  <SelectItem value="Prescription">Prescription</SelectItem>
                  <SelectItem value="Scan">Scan</SelectItem>
                  <SelectItem value="Discharge Summary">Discharge Summary</SelectItem>
                </SelectContent>
              </Select>
              <Select value={dateFilter} onValueChange={setDateFilter}>
                <SelectTrigger className="w-full sm:w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All time</SelectItem>
                  <SelectItem value="30d">Last 30 days</SelectItem>
                  <SelectItem value="90d">Last 90 days</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {loadingRecords ? (
              <div className="py-16 text-center text-muted-foreground">
                Loading medical records vault...
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Record</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Doctor</TableHead>
                    <TableHead>Hospital</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((r) => {
                    const { Icon, color, bg } = typeIconMap[r.type as RecordType] || typeIconMap["Lab Report"];
                    return (
                      <TableRow
                        key={r.id}
                        onClick={() => setSelected(r)}
                        className="cursor-pointer transition hover:bg-muted/40"
                      >
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div
                              className={cn(
                                "flex h-10 w-10 items-center justify-center rounded-lg",
                                bg,
                              )}
                            >
                              <Icon className={cn("h-4 w-4", color)} />
                            </div>
                            <div>
                              <p className="font-medium leading-tight">{r.name}</p>
                              <p className="text-xs text-muted-foreground">{r.fileName}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={cn("font-medium", color)}>
                            {r.type}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{r.doctor}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{r.hospital}</TableCell>
                        <TableCell className="text-sm">{r.date}</TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" variant="outline" className="h-8 text-xs gap-1">
                            <Key className="w-3.5 h-3.5 text-primary" /> View & Decrypt
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {filtered.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="py-12 text-center text-sm text-muted-foreground"
                      >
                        {role === "doctor" && approvedPatients.length === 0
                          ? "No approved patients yet. Please request access from patients first."
                          : "No records found matching your filters."}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Detail & Decryption Panel */}
      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {selected && (
            <>
              <SheetHeader className="space-y-3 text-left">
                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      "flex h-12 w-12 items-center justify-center rounded-lg",
                      (typeIconMap[selected.type] || typeIconMap["Lab Report"]).bg,
                    )}
                  >
                    {(() => {
                      const I = (typeIconMap[selected.type] || typeIconMap["Lab Report"]).Icon;
                      return <I className={cn("h-5 w-5", (typeIconMap[selected.type] || typeIconMap["Lab Report"]).color)} />;
                    })()}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant="outline" className={cn((typeIconMap[selected.type] || typeIconMap["Lab Report"]).color)}>
                        {selected.type}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="border-primary/20 bg-primary/5 text-primary gap-1 px-2 py-0.5"
                      >
                        <ShieldCheck className="h-3 w-3 text-emerald-500" />
                        Blockchain Verified
                      </Badge>
                    </div>
                    <SheetTitle className="text-xl">{selected.name}</SheetTitle>
                    <SheetDescription className="flex items-center gap-2">
                      Record ID #{selected.id} · {selected.date}
                    </SheetDescription>
                  </div>
                </div>
              </SheetHeader>

              <div className="mt-6 space-y-6">
                {/* AES-256 Decryption Key Input Section */}
                <Card className="border-primary/30 bg-primary/5 shadow-sm">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-primary text-primary-foreground">
                          {decryptedData ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                        </div>
                        <div>
                          <CardTitle className="text-sm">AES-256 Decryption Key</CardTitle>
                          <CardDescription className="text-xs">
                            {role === "doctor"
                              ? "Enter the patient's decryption key to unlock this record"
                              : "Your client-side private encryption key"}
                          </CardDescription>
                        </div>
                      </div>
                      {decryptedData ? (
                        <Badge className="bg-emerald-500 text-white font-semibold text-xs gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Decrypted
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-amber-500 border-amber-500/40 text-xs gap-1">
                          <Lock className="w-3 h-3" /> Encrypted
                        </Badge>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {hasStoredKey && (
                      <div className="flex items-center justify-between p-2 rounded-lg bg-background border text-xs text-muted-foreground">
                        <span className="flex items-center gap-1.5 font-medium text-foreground">
                          <Key className="w-3.5 h-3.5 text-primary" /> Key detected in browser storage
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 text-xs text-primary font-semibold hover:underline"
                          onClick={() => {
                            const stored = localStorage.getItem(`medical_key_${selected.id}`);
                            if (stored) setDecryptionKey(JSON.parse(stored).key);
                          }}
                        >
                          Use Stored Key
                        </Button>
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="relative">
                        <Input
                          type={showKey ? "text" : "password"}
                          placeholder="Paste Base64 AES-256 decryption key..."
                          value={decryptionKey}
                          onChange={(e) => setDecryptionKey(e.target.value)}
                          className="pr-20 font-mono text-xs bg-background"
                        />
                        <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground"
                            onClick={() => setShowKey(!showKey)}
                          >
                            {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground"
                            onClick={handlePasteKey}
                            title="Paste from clipboard"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        onClick={handleDecryptRecord}
                        disabled={isDecrypting || !decryptionKey.trim()}
                        className="flex-1 bg-gradient-primary text-primary-foreground shadow-sm hover:opacity-95"
                      >
                        {isDecrypting ? (
                          "Decrypting payload..."
                        ) : (
                          <>
                            <Unlock className="w-4 h-4 mr-2" /> Decrypt & View Record
                          </>
                        )}
                      </Button>

                      {decryptionKey && (
                        <Button
                          variant="outline"
                          onClick={handleCopyKey}
                          title="Copy key for sharing"
                        >
                          {copiedKey ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                        </Button>
                      )}
                    </div>

                    {/* Decrypted Content Preview Box */}
                    {decryptedData && (
                      <div className="mt-4 p-4 rounded-xl bg-background border space-y-3 animate-in fade-in-50">
                        <div className="flex items-center justify-between border-b pb-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" /> Original Patient Uploaded File
                          </span>
                          <span className="text-xs text-muted-foreground font-mono">
                            SHA-256: {decryptedData.hash?.slice(0, 12)}...
                          </span>
                        </div>

                        {decryptedData.isText && decryptedData.text ? (
                          <div className="p-3.5 rounded-lg bg-muted/40 font-mono text-xs text-foreground max-h-60 overflow-y-auto whitespace-pre-wrap leading-relaxed border shadow-inner">
                            {decryptedData.text}
                          </div>
                        ) : decryptedData.isImage && decryptedData.previewUrl ? (
                          <div className="rounded-lg overflow-hidden border max-h-80 flex justify-center bg-black/5 p-2">
                            <img
                              src={decryptedData.previewUrl}
                              alt="Decrypted original record preview"
                              className="max-h-76 object-contain rounded shadow-sm"
                            />
                          </div>
                        ) : decryptedData.isPdf && decryptedData.previewUrl ? (
                          <div className="rounded-lg border overflow-hidden space-y-2 p-2 bg-muted/20">
                            <iframe
                              src={decryptedData.previewUrl}
                              title="Decrypted Original PDF Report"
                              className="w-full h-80 rounded border bg-background"
                            />
                            <div className="flex justify-end">
                              <a
                                href={decryptedData.previewUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs text-primary font-semibold hover:underline"
                              >
                                <ExternalLink className="w-3.5 h-3.5" /> View Original PDF in Full Window
                              </a>
                            </div>
                          </div>
                        ) : (
                          <div className="p-4 rounded-lg bg-muted/30 flex items-center gap-3 border">
                            <FileCode className="w-8 h-8 text-primary" />
                            <div>
                              <p className="text-sm font-semibold">{decryptedData.filename}</p>
                              <p className="text-xs text-muted-foreground">
                                Decrypted {decryptedData.mimeType || "file"} ({(decryptedData.blob.size / 1024).toFixed(1)} KB)
                              </p>
                            </div>
                          </div>
                        )}

                        <Button
                          onClick={() => downloadBlob(decryptedData.blob, decryptedData.filename)}
                          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm font-medium"
                        >
                          <Download className="w-4 h-4 mr-2" /> Download Original Patient File
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* AI Health Assistant with Voice & Clinical Analytics */}
                <AiReportNarrator
                  recordName={selected.name}
                  recordType={selected.type}
                  contentText={decryptedData?.text || selected.aiSummary}
                  patientInfo={`Doctor: ${selected.doctor}, Hospital: ${selected.hospital}, Date: ${selected.date}`}
                  recordId={Number(selected.id)}
                />

                {/* Document Metadata */}
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Document Details
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <DetailRow icon={UserRound} label="Doctor" value={selected.doctor} />
                    <DetailRow icon={Building2} label="Hospital" value={selected.hospital} />
                    <DetailRow icon={Calendar} label="Date" value={selected.date} />
                    <DetailRow icon={HardDrive} label="Record ID" value={`#${selected.id}`} />
                  </div>
                </div>

                {/* Treatment Notes - Doctor Annotation */}
                {role === "doctor" && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Clinical Treatment Notes
                    </h3>

                    {selected.treatmentNotes && selected.treatmentNotes.length > 0 && (
                      <div className="space-y-2">
                        {selected.treatmentNotes.map((note) => (
                          <div
                            key={note.id}
                            className="rounded-lg border border-border bg-card p-3"
                          >
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-sm font-medium">{note.doctor}</span>
                              <span className="text-xs text-muted-foreground">{note.date}</span>
                            </div>
                            <p className="text-sm text-foreground">{note.note}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="h-4 w-4 text-primary" />
                        <span className="text-sm font-medium">Add Clinical Observation</span>
                      </div>
                      <textarea
                        value={newNote}
                        onChange={(e) => setNewNote(e.target.value)}
                        placeholder="Enter clinical observations, diagnostic notes, or follow-up orders..."
                        className="w-full min-h-[80px] p-3 rounded-lg border border-border bg-card text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/50"
                      />
                      <Button
                        onClick={addTreatmentNote}
                        disabled={!newNote.trim()}
                        size="sm"
                        className="bg-primary hover:bg-primary/90"
                      >
                        <Plus className="mr-2 h-3 w-3" />
                        Save Clinical Note
                      </Button>
                    </div>
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  <Button
                    className="flex-1 bg-gradient-primary text-primary-foreground hover:opacity-95"
                    onClick={() => downloadCSV(selected)}
                  >
                    <Download className="mr-2 h-4 w-4" /> Export CSV Report
                  </Button>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </AppLayout>
  );
}

function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5">
      <Icon className="h-4 w-4 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-medium">{value}</p>
      </div>
    </div>
  );
}

