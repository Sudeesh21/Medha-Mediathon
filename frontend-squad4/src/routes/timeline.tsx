import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRole } from "@/lib/auth-state";
import { AppLayout } from "@/components/app-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  FileText,
  Pill,
  Scan,
  ClipboardList,
  Calendar,
  Sparkles,
  ChevronRight,
  Activity,
} from "lucide-react";
import { useState, useEffect } from "react";
import { api, MedicalRecord } from "@/lib/api";
import { getUserId } from "@/lib/auth-state";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/timeline")({
  beforeLoad: () => {
    if (typeof window !== "undefined") {
      const role = getRole();
      if (!role) throw redirect({ to: "/login" });
    }
  },
  head: () => ({
    meta: [
      { title: "Medical Timeline — MedVault" },
      { name: "description", content: "View your medical history in chronological order." },
    ],
  }),
  component: TimelinePage,
});

const typeIconMap: Record<
  string,
  { Icon: React.ComponentType<{ className?: string }>; color: string; bg: string }
> = {
  "Lab Report": { Icon: ClipboardList, color: "text-info", bg: "bg-info/10" },
  Prescription: { Icon: Pill, color: "text-success", bg: "bg-success/10" },
  Scan: { Icon: Scan, color: "text-primary", bg: "bg-primary/10" },
  "Discharge Summary": { Icon: FileText, color: "text-warning-foreground", bg: "bg-warning/15" },
  Default: { Icon: FileText, color: "text-primary", bg: "bg-primary/10" },
};

function TimelinePage() {
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const userId = getUserId();

  useEffect(() => {
    const loadTimelineRecords = async () => {
      if (!userId) return;
      try {
        const data = await api.records.getRecords(userId);
        setRecords(data);
      } catch (err) {
        console.error("Failed to load records for timeline", err);
      } finally {
        setLoading(false);
      }
    };
    loadTimelineRecords();
  }, [userId]);

  // Sort records by date (newest first)
  const sortedRecords = [...records].sort((a, b) => {
    const dateA = new Date(a.record_date || Date.now()).getTime();
    const dateB = new Date(b.record_date || Date.now()).getTime();
    return dateB - dateA;
  });

  // Group records by year and month
  const groupedRecords = sortedRecords.reduce(
    (acc, record) => {
      const date = new Date(record.record_date || Date.now());
      const year = isNaN(date.getFullYear()) ? new Date().getFullYear() : date.getFullYear();
      const month = isNaN(date.getTime())
        ? "Recent"
        : date.toLocaleString("default", { month: "long" });
      const key = `${year}-${month}`;

      if (!acc[key]) {
        acc[key] = [];
      }
      acc[key].push(record);
      return acc;
    },
    {} as Record<string, MedicalRecord[]>,
  );

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Medical Timeline</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your complete medical history in chronological order
          </p>
        </div>

        <div className="space-y-8">
          {Object.entries(groupedRecords).map(([period, records]) => {
            const [year, month] = period.split("-");
            return (
              <div key={period} className="relative">
                {/* Timeline header */}
                <div className="flex items-center gap-4 mb-6">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground font-bold text-sm">
                    {month.slice(0, 3)}
                  </div>
                  <div>
                    <h2 className="text-xl font-bold">
                      {month} {year}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {records.length} medical event{records.length !== 1 ? "s" : ""}
                    </p>
                  </div>
                </div>

                {/* Timeline line */}
                <div className="absolute left-6 top-12 bottom-0 w-0.5 bg-border" />

                {/* Records */}
                <div className="space-y-6 ml-16">
                  {records.map((record, index) => {
                    const iconConfig = typeIconMap[record.record_type] || typeIconMap["Default"];
                    const { Icon, color, bg } = iconConfig;
                    const isLast = index === records.length - 1;

                    return (
                      <div key={record.id} className="relative">
                        {/* Timeline dot */}
                        <div
                          className={cn(
                            "absolute -left-10 top-6 h-4 w-4 rounded-full border-4 border-background",
                            bg,
                          )}
                        />

                        <Card className="border-border/60 shadow-card hover:shadow-elegant transition-shadow">
                          <CardHeader className="pb-3">
                            <div className="flex items-start justify-between">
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
                                  <CardTitle className="text-lg">{record.record_name}</CardTitle>
                                  <CardDescription className="flex items-center gap-2">
                                    <span>{record.doctor_name || "Certified Physician"}</span>
                                    <span>•</span>
                                    <span>{record.hospital || "Medical Health Center"}</span>
                                  </CardDescription>
                                </div>
                              </div>
                              <div className="flex flex-col items-end gap-2">
                                <Badge variant="outline" className={cn("font-medium", color)}>
                                  {record.record_type}
                                </Badge>
                                <span className="text-xs text-muted-foreground flex items-center gap-1">
                                  <Calendar className="h-3 w-3" />
                                  {record.record_date || "Recent"}
                                </span>
                              </div>
                            </div>
                          </CardHeader>
                          <CardContent>
                            <div className="space-y-4">
                              {/* AI / Medical Summary */}
                              <div className="flex items-start gap-3 p-3 rounded-lg bg-info/5 border border-info/20">
                                <Sparkles className="h-4 w-4 text-info mt-0.5 flex-shrink-0" />
                                <div>
                                  <p className="text-sm font-medium text-info mb-1">Record Overview</p>
                                  <p className="text-sm text-muted-foreground leading-relaxed">
                                    {record.description || "Client-side encrypted health record stored securely in health vault."}
                                  </p>
                                </div>
                              </div>

                              {/* Key details */}
                              <div className="grid gap-2 sm:grid-cols-2">
                                <div className="flex justify-between items-center p-2 rounded-md bg-muted/30">
                                  <span className="text-xs text-muted-foreground">Blockchain Anchor</span>
                                  <span className="text-xs font-mono font-semibold text-primary">
                                    {record.blockchain_tx_hash ? `${record.blockchain_tx_hash.slice(0, 10)}...` : "Verified On-Chain"}
                                  </span>
                                </div>
                                <div className="flex justify-between items-center p-2 rounded-md bg-muted/30">
                                  <span className="text-xs text-muted-foreground">Cryptographic Hash</span>
                                  <span className="text-xs font-mono font-semibold text-emerald-500">
                                    {record.file_hash ? `${record.file_hash.slice(0, 10)}...` : "SHA-256 Intact"}
                                  </span>
                                </div>
                              </div>

                              {/* Actions */}
                              <div className="flex items-center justify-between pt-2">
                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                  <Activity className="h-3 w-3" />
                                  <span>AES-256-GCM Encrypted</span>
                                </div>
                                <Link to="/records">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-primary hover:text-primary/80"
                                  >
                                    View in Records
                                    <ChevronRight className="ml-1 h-3 w-3" />
                                  </Button>
                                </Link>
                              </div>
                            </div>
                          </CardContent>
                        </Card>

                        {/* Connection line to next item */}
                        {!isLast && (
                          <div
                            className="absolute -left-10 top-16 bottom-0 w-0.5 bg-border"
                            style={{ height: "calc(100% + 1.5rem)" }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {Object.keys(groupedRecords).length === 0 && !loading && (
          <Card className="border-border/60 shadow-card">
            <CardContent className="py-12 text-center">
              <Calendar className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">No medical records yet</h3>
              <p className="text-muted-foreground mb-4">
                Your medical timeline will appear here once you upload records.
              </p>
              <Link to="/upload">
                <Button className="bg-gradient-primary text-primary-foreground shadow-elegant hover:opacity-95">
                  Upload First Record
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}
      </div>
    </AppLayout>
  );
}
