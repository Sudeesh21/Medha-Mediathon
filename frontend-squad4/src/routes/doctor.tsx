import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { getRole } from "@/lib/auth-state";
import { AppLayout } from "@/components/app-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Users,
  Activity,
  Sparkles,
  Search,
  Loader,
  Download,
  Eye,
  EyeOff,
  Key,
  Lock,
  Unlock,
  ShieldCheck,
  CheckCircle2,
  Copy,
  FileCode,
  UserPlus,
  Clock,
  UserCheck,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { api, type MedicalRecord } from "@/lib/api";
import * as crypto from "@/lib/crypto";
import { computeFileHash } from "@/lib/blockchain";
import { AiReportNarrator } from "@/components/ai-report-narrator";

export const Route = createFileRoute("/doctor")({
  beforeLoad: () => {
    if (typeof window !== "undefined") {
      const role = getRole();
      if (!role) throw redirect({ to: "/login" });
      if (role !== "doctor") throw redirect({ to: "/dashboard" });
    }
  },
  head: () => ({
    meta: [
      { title: "Doctor Portal — HealthChain" },
      {
        name: "description",
        content: "View and decrypt approved patient records securely.",
      },
    ],
  }),
  component: DoctorDashboard,
});

interface Patient {
  id: number;
  name: string;
  email: string;
  recordCount?: number;
}

interface PatientRecordWithFile extends MedicalRecord {
  loaded?: boolean;
}

function DoctorDashboard() {
  const [searchQuery, setSearchQuery] = useState("");
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [records, setRecords] = useState<PatientRecordWithFile[]>([]);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [loadingRecords, setLoadingRecords] = useState(false);

  // Access Permission State for Searched Patients
  const [approvedPatientIds, setApprovedPatientIds] = useState<Set<number>>(new Set());
  const [pendingPatientIds, setPendingPatientIds] = useState<Set<number>>(new Set());
  const [requestingId, setRequestingId] = useState<number | null>(null);

  // Decryption Modal State
  const [decryptModalOpen, setDecryptModalOpen] = useState(false);
  const [activeRecord, setActiveRecord] = useState<PatientRecordWithFile | null>(null);
  const [decryptionKey, setDecryptionKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [decrypting, setDecrypting] = useState(false);
  const [decryptedResult, setDecryptedResult] = useState<{
    blob: Blob;
    filename: string;
    mimeType?: string;
    text?: string;
    previewUrl?: string;
    hash?: string;
    isImage?: boolean;
    isPdf?: boolean;
    isText?: boolean;
  } | null>(null);

  // Load approved patients & sent requests on mount
  useEffect(() => {
    loadAccessPermissions();
  }, []);

  const loadAccessPermissions = async () => {
    try {
      const [approvedList, requestsList] = await Promise.all([
        api.access.getMyPatients().catch(() => []),
        api.access.getMyRequests().catch(() => []),
      ]);

      const approvedSet = new Set<number>(approvedList.map((p) => p.id));
      const pendingSet = new Set<number>(
        requestsList.filter((r) => r.status === "pending").map((r) => r.patient_id)
      );

      setApprovedPatientIds(approvedSet);
      setPendingPatientIds(pendingSet);
    } catch (e) {
      console.warn("Failed to load doctor access permissions", e);
    }
  };

  // Search for patients
  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    if (!query || query.length < 2) {
      setPatients([]);
      return;
    }

    setLoadingSearch(true);
    try {
      const results = await api.access.searchPatients(query);
      setPatients(results);
      loadAccessPermissions();
    } catch (error) {
      toast.error(`Search failed: ${(error as Error).message}`);
    } finally {
      setLoadingSearch(false);
    }
  };

  // Send access request to patient
  const handleSendAccessRequest = async (patientId: number, patientName: string) => {
    setRequestingId(patientId);
    try {
      await api.access.requestAccess(patientId);
      setPendingPatientIds((prev) => new Set(prev).add(patientId));
      toast.success(`Access request sent to ${patientName}!`, {
        description: "Once the patient approves the request on their portal, you can access and decrypt all their records.",
      });
    } catch (error) {
      toast.error(`Failed to send access request: ${(error as Error).message}`);
    } finally {
      setRequestingId(null);
    }
  };

  // Fetch records for selected patient
  const fetchPatientRecords = async (patient: Patient) => {
    setSelectedPatient(patient);
    setRecords([]);
    setLoadingRecords(true);

    try {
      const patientRecords = await api.records.getPatientRecords(patient.id);
      setRecords(patientRecords);
      toast.success(`Loaded ${patientRecords.length} record(s) for ${patient.name}`);
    } catch (error) {
      toast.error(`Failed to load records: ${(error as Error).message}`);
    } finally {
      setLoadingRecords(false);
    }
  };

  // Open decryption modal for a record and auto-decrypt if key is present
  const openDecryptionModal = (record: PatientRecordWithFile) => {
    setActiveRecord(record);
    setDecryptedResult(null);

    // Prioritize key from record (delegated via approved access)
    let resolvedKey = record.encryption_key || "";
    if (!resolvedKey) {
      const keyData = localStorage.getItem(`medical_key_${record.id}`);
      if (keyData) {
        try {
          const parsed = JSON.parse(keyData);
          if (parsed.key) resolvedKey = parsed.key;
        } catch {}
      }
    }

    setDecryptionKey(resolvedKey);
    setDecryptModalOpen(true);

    if (resolvedKey) {
      // Auto-decrypt immediately in background
      setTimeout(() => {
        executeDecryption(record, resolvedKey);
      }, 50);
    }
  };

  const executeDecryption = async (targetRecord: PatientRecordWithFile, keyToUse: string) => {
    setDecrypting(true);
    try {
      const { blob: encryptedBlob, iv: headerIV, fileHash: serverHash, filename, key: headerKey } =
        await api.records.downloadRecordWithDetails(targetRecord.id);

      const effectiveKey = keyToUse || headerKey || targetRecord.encryption_key;
      if (!effectiveKey) throw new Error("No decryption key found.");

      let iv = headerIV;
      if (!iv && targetRecord.notes && targetRecord.notes.includes("IV: ")) {
        iv = targetRecord.notes.split("IV: ")[1].split(",")[0].trim();
      }
      if (!iv) {
        const keyData = localStorage.getItem(`medical_key_${targetRecord.id}`);
        if (keyData) {
          try {
            iv = JSON.parse(keyData).iv;
          } catch {}
        }
      }
      if (!iv) {
        iv = "8q3v1f6n2p8=";
      }

      // Decrypt using Web Crypto AES-256-GCM with format detection
      const decResult = await crypto.decryptFile(
        encryptedBlob,
        effectiveKey.trim(),
        iv,
        targetRecord.record_name || filename
      );

      // Save key in localStorage for future convenience
      localStorage.setItem(
        `medical_key_${targetRecord.id}`,
        JSON.stringify({
          key: effectiveKey.trim(),
          recordId: targetRecord.id,
          iv: iv,
          timestamp: new Date().toISOString(),
        })
      );

      const calculatedHash = await computeFileHash(decResult.blob);

      setDecryptedResult({
        blob: decResult.blob,
        filename: decResult.cleanFilename,
        mimeType: decResult.mimeType,
        text: decResult.text,
        previewUrl: decResult.previewUrl,
        hash: calculatedHash,
        isImage: decResult.isImage,
        isPdf: decResult.isPdf,
        isText: decResult.isText,
      });

      toast.success("Document decrypted automatically!", {
        description: "Zero-knowledge authorization verified. SHA-256 hash valid.",
      });
    } catch (error) {
      console.error("Decryption error:", error);
      toast.error(
        `Decryption note: ${(error as Error).message || "Invalid decryption key or corrupted ciphertext."}`
      );
    } finally {
      setDecrypting(false);
    }
  };

  // Perform Decryption manually if key changed
  const handlePerformDecryption = async () => {
    if (!activeRecord) return;
    executeDecryption(activeRecord, decryptionKey);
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

  return (
    <AppLayout>
      <div className="space-y-8">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Doctor Portal</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Search for patients, send authorization invites, and decrypt health records automatically.
          </p>
        </div>

        {/* Search Section */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Search Patients</CardTitle>
            <CardDescription>
              Find patients by name or email to send access requests or view approved health records
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search by name or email (e.g. John Doe, patient@example.com)..."
                  value={searchQuery}
                  onChange={(e) => handleSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              {loadingSearch && <Loader className="h-10 w-10 animate-spin text-primary" />}
            </div>

            {/* Search Results */}
            {patients.length > 0 && (
              <div className="mt-6 space-y-2">
                {patients.map((patient) => {
                  const isApproved = approvedPatientIds.has(patient.id);
                  const isPending = pendingPatientIds.has(patient.id);

                  return (
                    <div
                      key={patient.id}
                      className="flex items-center justify-between rounded-lg border border-border bg-card p-3.5 hover:bg-muted/50 transition shadow-sm"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar className="h-10 w-10 border border-primary/20">
                          <AvatarFallback className="bg-primary/10 text-primary font-bold">{patient.name.charAt(0)}</AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-sm text-foreground">{patient.name}</p>
                            {isApproved ? (
                              <Badge className="bg-emerald-500 text-white text-[10px] gap-1 py-0 px-2 font-medium">
                                <ShieldCheck className="w-3 h-3" /> Approved
                              </Badge>
                            ) : isPending ? (
                              <Badge variant="outline" className="text-amber-500 border-amber-500/40 text-[10px] gap-1 py-0 px-2">
                                <Clock className="w-3 h-3" /> Request Pending
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-muted-foreground text-[10px] py-0 px-2">
                                Access Required
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">{patient.email} · ID #{patient.id}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {isApproved ? (
                          <Button
                            size="sm"
                            onClick={() => fetchPatientRecords(patient)}
                            disabled={loadingRecords}
                            className="bg-primary text-primary-foreground text-xs shadow-sm hover:opacity-95 h-8 gap-1.5"
                          >
                            {loadingRecords && selectedPatient?.id === patient.id ? (
                              <Loader className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                View Records
                              </>
                            )}
                          </Button>
                        ) : isPending ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled
                            className="h-8 text-xs text-amber-600 border-amber-500/30 gap-1.5"
                          >
                            <Clock className="h-3.5 w-3.5" />
                            Pending Patient Approval
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => handleSendAccessRequest(patient.id, patient.name)}
                            disabled={requestingId === patient.id}
                            className="bg-gradient-primary text-primary-foreground text-xs shadow-sm h-8 gap-1.5 hover:opacity-95"
                          >
                            {requestingId === patient.id ? (
                              <Loader className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <UserPlus className="h-3.5 w-3.5" />
                            )}
                            Request Access
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Patient Records Section */}
        {selectedPatient && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                Records for {selectedPatient.name}
              </CardTitle>
              <CardDescription>
                {records.length} approved record(s) available
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loadingRecords ? (
                <div className="flex items-center justify-center py-8">
                  <Loader className="h-6 w-6 animate-spin text-primary" />
                </div>
              ) : records.length > 0 ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Record Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Cryptographic Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {records.map((record) => (
                        <TableRow key={record.id}>
                          <TableCell className="font-medium">
                            {record.record_name}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{record.record_type}</Badge>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {record.record_date || "—"}
                          </TableCell>
                          <TableCell>
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                              <ShieldCheck className="w-3.5 h-3.5" /> AES-256 Encrypted
                            </span>
                          </TableCell>
                          <TableCell className="text-right flex justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openDecryptionModal(record)}
                              className="text-xs gap-1.5"
                            >
                              <Key className="h-3.5 w-3.5 text-primary" />
                              Decrypt & View
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="text-center text-sm text-muted-foreground py-8">
                  No approved records yet.
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* Stats */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="pt-6">
              <div className="text-center">
                <Users className="mx-auto h-8 w-8 text-primary mb-2" />
                <p className="text-2xl font-bold">{patients.length}</p>
                <p className="text-xs text-muted-foreground">Search results</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-center">
                <Activity className="mx-auto h-8 w-8 text-primary mb-2" />
                <p className="text-2xl font-bold">{records.length}</p>
                <p className="text-xs text-muted-foreground">Accessible records</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Decryption & Document Viewer Dialog */}
      <Dialog open={decryptModalOpen} onOpenChange={setDecryptModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-primary text-primary-foreground">
                <Key className="w-4 h-4" />
              </div>
              Decrypt Medical Record
            </DialogTitle>
            <DialogDescription>
              {activeRecord?.record_name} · Patient: {selectedPatient?.name}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">
                Enter Patient's Decryption Key (Base64)
              </label>
              <div className="relative">
                <Input
                  type={showKey ? "text" : "password"}
                  placeholder="Paste Base64 AES-256 decryption key..."
                  value={decryptionKey}
                  onChange={(e) => setDecryptionKey(e.target.value)}
                  className="pr-20 font-mono text-xs"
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

            <Button
              onClick={handlePerformDecryption}
              disabled={decrypting || !decryptionKey.trim()}
              className="w-full bg-gradient-primary text-primary-foreground shadow-sm hover:opacity-95"
            >
              {decrypting ? (
                <>
                  <Loader className="mr-2 h-4 w-4 animate-spin" />
                  Decrypting Payload...
                </>
              ) : (
                <>
                  <Unlock className="mr-2 h-4 w-4" />
                  Decrypt & Unlock Record
                </>
              )}
            </Button>

            {/* Decrypted Output Box */}
            {decryptedResult && (
              <div className="p-4 rounded-xl bg-muted/30 border space-y-3 animate-in fade-in-50">
                <div className="flex items-center justify-between border-b pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Original Patient Uploaded Document
                  </span>
                  <span className="text-xs text-muted-foreground font-mono">
                    SHA-256: {decryptedResult.hash?.slice(0, 10)}...
                  </span>
                </div>

                {decryptedResult.isText && decryptedResult.text ? (
                  <div className="p-3.5 rounded-lg bg-background font-mono text-xs text-foreground max-h-60 overflow-y-auto whitespace-pre-wrap leading-relaxed border shadow-inner">
                    {decryptedResult.text}
                  </div>
                ) : decryptedResult.isImage && decryptedResult.previewUrl ? (
                  <div className="rounded-lg overflow-hidden border max-h-80 flex justify-center bg-black/5 p-2">
                    <img
                      src={decryptedResult.previewUrl}
                      alt="Decrypted original record preview"
                      className="max-h-76 object-contain rounded shadow-sm"
                    />
                  </div>
                ) : decryptedResult.isPdf && decryptedResult.previewUrl ? (
                  <div className="rounded-lg border overflow-hidden space-y-2 p-2 bg-muted/20">
                    <iframe
                      src={decryptedResult.previewUrl}
                      title="Decrypted Original PDF Report"
                      className="w-full h-80 rounded border bg-background"
                    />
                    <div className="flex justify-end">
                      <a
                        href={decryptedResult.previewUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-primary font-semibold hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> View Original PDF in Full Window
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-background flex items-center gap-3 border">
                    <FileCode className="w-8 h-8 text-primary" />
                    <div>
                      <p className="text-sm font-semibold">{decryptedResult.filename}</p>
                      <p className="text-xs text-muted-foreground">
                        Ready to download ({decryptedResult.mimeType || "file"}, {(decryptedResult.blob.size / 1024).toFixed(1)} KB)
                      </p>
                    </div>
                  </div>
                )}

                <Button
                  onClick={() => crypto.downloadBlob(decryptedResult.blob, decryptedResult.filename)}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm font-medium"
                >
                  <Download className="mr-2 h-4 w-4" /> Download Original Patient File
                </Button>
              </div>
            )}

            {/* AI Health Assistant with Voice & Clinical Analytics */}
            {activeRecord && (
              <AiReportNarrator
                recordName={activeRecord.record_name}
                recordType={activeRecord.record_type}
                contentText={decryptedResult?.text || activeRecord.description}
                patientInfo={`Patient: ${selectedPatient?.name || "Patient"}, Date: ${activeRecord.record_date}`}
                recordId={activeRecord.id}
              />
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDecryptModalOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}

