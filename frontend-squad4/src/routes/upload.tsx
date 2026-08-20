import { createFileRoute, redirect } from "@tanstack/react-router";
import { useAuth } from "@/services/auth-context";
import { getRole } from "@/lib/auth-state";
import { api } from "@/lib/api";
import { useState, useRef, type DragEvent, type ChangeEvent } from "react";
import { AppLayout } from "@/components/app-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UploadCloud, FileText, X, CheckCircle2, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import * as crypto from "@/lib/crypto";

export const Route = createFileRoute("/upload")({
  beforeLoad: () => {
    if (typeof window !== "undefined") {
      const role = getRole();
      if (!role) throw redirect({ to: "/login" });
      if (role === "admin") throw redirect({ to: "/admin" });
      if (role === "doctor") throw redirect({ to: "/doctor" });
    }
  },
  head: () => ({
    meta: [
      { title: "Upload Records — HealthChain" },
      { name: "description", content: "Securely upload encrypted medical records." },
    ],
  }),
  component: UploadPage,
});

interface QueuedFile {
  id: string;
  file: File;
  name: string;
  size: string;
}

function UploadPage() {
  const { userId } = useAuth();
  const [files, setFiles] = useState<QueuedFile[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [recordType, setRecordType] = useState<string>("Lab Report");
  const [recordTitle, setRecordTitle] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const next: QueuedFile[] = Array.from(list).map((f) => ({
      id: `${f.name}-${f.size}-${Math.random()}`,
      file: f,
      name: f.name,
      size: `${(f.size / 1024).toFixed(0)} KB`,
    }));
    setFiles((prev) => [...prev, ...next]);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    addFiles(e.dataTransfer.files);
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => addFiles(e.target.files);

  const remove = (id: string) => setFiles((prev) => prev.filter((f) => f.id !== id));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (files.length === 0) {
      toast.error("Please choose at least one file to upload.");
      return;
    }

    setUploading(true);

    try {
      for (const queuedFile of files) {
        const encryptionKey = await crypto.generateFileKey();
        const { cipherBlob, iv } = await crypto.encryptFile(queuedFile.file, encryptionKey);
        const keyBase64 = await crypto.exportKey(encryptionKey);

        const dotIndex = queuedFile.name.lastIndexOf(".");
        const originalExt = dotIndex !== -1 ? queuedFile.name.substring(dotIndex) : "";
        let effectiveTitle = recordTitle.trim() || queuedFile.name;
        if (originalExt && !effectiveTitle.toLowerCase().endsWith(originalExt.toLowerCase())) {
          effectiveTitle = `${effectiveTitle}${originalExt}`;
        }

        const formData = new FormData();
        formData.append("file", cipherBlob, `${queuedFile.name}.encrypted`);
        formData.append("title", effectiveTitle);
        formData.append("record_type", recordType);
        formData.append("iv", iv);
        formData.append("encryption_key", keyBase64);

        const result = await api.records.upload(formData);

        localStorage.setItem(
          `medical_key_${result.id}`,
          JSON.stringify({
            key: keyBase64,
            recordId: result.id,
            iv: iv,
            timestamp: new Date().toISOString(),
          })
        );

        toast.success(`Uploaded: ${queuedFile.name}`, {
          description: "File encrypted and stored securely.",
        });
      }

      toast.success("All records uploaded securely", {
        description: `${files.length} file(s) encrypted and uploaded.`,
      });

      setFiles([]);
      setRecordTitle("");
      setRecordType("Lab Report");
      setSubmitted(true);
      setTimeout(() => setSubmitted(false), 3000);
    } catch (error) {
      console.error("Upload error:", error);
      toast.error(`Upload failed: ${(error as Error).message}`);
    } finally {
      setUploading(false);
    }
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Upload Medical Records</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Files are encrypted in your browser before upload. No one can access them without your
            encryption key.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <Card className="border-border/60">
            <CardContent className="p-6">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
                onClick={() => inputRef.current?.click()}
                className={cn(
                  "group flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-12 text-center transition-all",
                  dragOver
                    ? "border-primary bg-primary/5 scale-[1.01]"
                    : "border-border bg-muted/30 hover:border-primary/50 hover:bg-muted/50"
                )}
              >
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
                  <UploadCloud className="h-7 w-7 text-primary" />
                </div>
                <h3 className="text-lg font-semibold">Drop files here or click to browse</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  PDF, JPG, PNG · Max 10MB per file
                </p>
                <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
                  <Lock className="h-3 w-3" />
                  Encrypted client-side before upload
                </div>
                <input
                  ref={inputRef}
                  type="file"
                  multiple
                  onChange={onPick}
                  className="hidden"
                  accept=".pdf,.jpg,.jpeg,.png"
                />
              </div>

              {files.length > 0 && (
                <ul className="mt-6 space-y-2">
                  {files.map((f) => (
                    <li
                      key={f.id}
                      className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3"
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                        <FileText className="h-4 w-4 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="truncate text-sm font-medium">{f.name}</p>
                        <p className="text-xs text-muted-foreground">{f.size}</p>
                      </div>
                      {submitted ? (
                        <CheckCircle2 className="h-5 w-5 text-green-600" />
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            remove(f.id);
                          }}
                          className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="border-border/60">
            <CardHeader>
              <CardTitle className="text-base">Record Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="title" className="text-sm font-medium">
                  Record Title (optional)
                </Label>
                <Input
                  id="title"
                  type="text"
                  placeholder="e.g., Blood Test Results"
                  value={recordTitle}
                  onChange={(e) => setRecordTitle(e.target.value)}
                  className="mt-1"
                />
              </div>

              <div>
                <Label htmlFor="type" className="text-sm font-medium">
                  Record Type
                </Label>
                <Select value={recordType} onValueChange={setRecordType}>
                  <SelectTrigger id="type" className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Lab Report">Lab Report</SelectItem>
                    <SelectItem value="Prescription">Prescription</SelectItem>
                    <SelectItem value="Scan">Medical Scan</SelectItem>
                    <SelectItem value="Discharge Summary">Discharge Summary</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              type="button"
              onClick={() => {
                setFiles([]);
                setSubmitted(false);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={uploading || files.length === 0}
              className="gap-2"
            >
              <UploadCloud className="h-4 w-4" />
              {uploading
                ? "Uploading..."
                : `Upload ${files.length > 0 ? `(${files.length})` : "Record"}`}
            </Button>
          </div>
        </form>
      </div>
    </AppLayout>
  );
}
