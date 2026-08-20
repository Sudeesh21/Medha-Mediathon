import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppLayout, StatusBadge } from "@/components/app-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Search, FileText, Plus, ShieldAlert, CheckCircle2 } from "lucide-react";
import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { api, Patient } from "@/lib/api";

import { getRole } from "@/lib/auth-state";
import { redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/doctor/patients")({
  beforeLoad: () => {
    if (typeof window !== "undefined") {
      const role = getRole();
      if (!role) throw redirect({ to: "/login" });
      if (role !== "doctor") throw redirect({ to: "/dashboard" });
    }
  },
  head: () => ({
    meta: [
      { title: "Patients — MedVault" },
      { name: "description", content: "Full patient roster with risk scores and quick actions." },
    ],
  }),
  component: PatientsPage,
});

function PatientsPage() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestPatientId, setRequestPatientId] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Patient[]>([]);
  const [searching, setSearching] = useState(false);

  const fetchPatients = async () => {
    try {
      const data = await api.access.getMyPatients();
      setPatients(data);
    } catch (error) {
      toast.error(`Failed to load patients: ${(error as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPatients();
  }, []);

  const handleSearchPatient = async (term: string) => {
    setSearchQuery(term);
    if (term.length < 2) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const results = await api.access.searchPatients(term);
      setSearchResults(results);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleRequestAccess = async (targetId?: number) => {
    const patientId = targetId || Number(requestPatientId);
    if (!patientId) {
      toast.error("Enter a valid patient ID");
      return;
    }

    try {
      await api.access.requestAccess(patientId);
      toast.success("Access request sent to patient!", {
        description: "Patient will receive your request on their portal.",
      });
      setRequestPatientId("");
      setSearchQuery("");
      setSearchResults([]);
    } catch (error) {
      toast.error(`Failed to request access: ${(error as Error).message}`);
    }
  };

  const filtered = patients.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Patients Roster</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {patients.length} patient{patients.length !== 1 ? "s" : ""} with active authorized access
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 relative">
            <div className="relative">
              <Input
                placeholder="Search patient by name / email..."
                value={searchQuery}
                onChange={(e) => handleSearchPatient(e.target.value)}
                className="w-72"
              />
              {searchResults.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-popover border rounded-lg shadow-xl z-50 p-2 space-y-1">
                  {searchResults.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between p-2 rounded hover:bg-muted cursor-pointer text-sm"
                      onClick={() => handleRequestAccess(p.id)}
                    >
                      <div>
                        <p className="font-semibold">{p.name}</p>
                        <p className="text-xs text-muted-foreground">{p.email} (ID: {p.id})</p>
                      </div>
                      <Button size="sm" variant="outline" className="h-7 text-xs">
                        Request
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="or Patient ID"
                value={requestPatientId}
                onChange={(e) => setRequestPatientId(e.target.value)}
                className="w-28"
              />
              <Button onClick={() => handleRequestAccess()}>
                <Plus className="mr-2 h-4 w-4" /> Request Access
              </Button>
            </div>
          </div>
        </div>

        <Card className="border-border/60 shadow-card">
          <CardHeader>
            <div className="flex items-center justify-between gap-4">
              <div>
                <CardTitle className="text-lg">Authorized Patients</CardTitle>
                <CardDescription>
                  Patients who have granted you access to their medical records
                </CardDescription>
              </div>
              <div className="relative w-full max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Filter roster..."
                  className="pl-9"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="text-center py-8">Loading patients...</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Patient</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Blood Group</TableHead>
                    <TableHead>Access Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-9 w-9">
                            <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                              {p.name
                                .split(" ")
                                .map((n: string) => n[0])
                                .join("")}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-medium leading-tight">{p.name}</p>
                            <p className="text-xs text-muted-foreground">Patient ID: {p.id}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{p.email}</TableCell>
                      <TableCell className="text-sm font-semibold">{p.blood_group || "O+"}</TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" /> Approved
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <Link to="/records">
                          <Button variant="outline" size="sm">
                            <FileText className="mr-2 h-4 w-4" />
                            View Records
                          </Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filtered.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                        {patients.length === 0
                          ? "No approved patients yet. Request access above to get started."
                          : "No patients match your search."}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}

