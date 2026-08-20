import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRole } from "@/lib/auth-state";
import { AppLayout } from "@/components/app-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Calendar as CalendarIcon,
  Clock,
  User,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Stethoscope,
  Building,
  Plus,
} from "lucide-react";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { api, Appointment, User as UserModel } from "@/lib/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/appointments")({
  beforeLoad: () => {
    if (typeof window !== "undefined") {
      const role = getRole();
      if (!role) throw redirect({ to: "/login" });
    }
  },
  head: () => ({
    meta: [
      { title: "Appointments — MedVault" },
      { name: "description", content: "Schedule and manage doctor consultations." },
    ],
  }),
  component: AppointmentsPage,
});

function AppointmentsPage() {
  const role = getRole();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<UserModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [showBooking, setShowBooking] = useState(false);

  // Booking Form State
  const [selectedDoctorId, setSelectedDoctorId] = useState<number | null>(null);
  const [appointmentDate, setAppointmentDate] = useState("");
  const [appointmentTime, setAppointmentTime] = useState("10:00 AM");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchAppointmentsAndDoctors = async () => {
    try {
      const [apptsData, docsData] = await Promise.all([
        api.appointments.getAll(),
        api.auth.getDoctors(),
      ]);
      setAppointments(apptsData);
      setDoctors(docsData);
      if (docsData.length > 0 && !selectedDoctorId) {
        setSelectedDoctorId(docsData[0].id);
      }
    } catch (error) {
      toast.error(`Failed to load appointments: ${(error as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAppointmentsAndDoctors();
  }, []);

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoctorId) {
      toast.error("Please select a doctor.");
      return;
    }
    if (!appointmentDate) {
      toast.error("Please choose an appointment date.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.appointments.create({
        doctor_id: selectedDoctorId,
        appointment_date: appointmentDate,
        appointment_time: appointmentTime,
        reason: reason || "General Consultation",
        notes,
      });
      toast.success("Appointment request submitted successfully!");
      setAppointments((prev) => [...prev, created]);
      setShowBooking(false);
      setReason("");
      setNotes("");
    } catch (error) {
      toast.error(`Failed to book appointment: ${(error as Error).message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (
    appointmentId: number,
    status: "confirmed" | "completed" | "cancelled"
  ) => {
    try {
      const updated = await api.appointments.updateStatus(appointmentId, status);
      toast.success(`Appointment status updated to ${status}!`);
      setAppointments((prev) =>
        prev.map((a) => (a.id === appointmentId ? { ...a, status: updated.status } : a))
      );
    } catch (error) {
      toast.error(`Failed to update status: ${(error as Error).message}`);
    }
  };

  const timeSlots = [
    "09:00 AM",
    "10:00 AM",
    "11:00 AM",
    "01:30 PM",
    "02:30 PM",
    "03:30 PM",
    "04:30 PM",
  ];

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Appointments</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {role === "doctor"
                ? "Manage patient consultation bookings and schedule"
                : "Schedule and track consultations with certified doctors"}
            </p>
          </div>
          {role === "patient" && (
            <Button
              onClick={() => setShowBooking(!showBooking)}
              className="bg-gradient-primary text-primary-foreground shadow-elegant hover:opacity-95"
            >
              <Plus className="mr-2 h-4 w-4" />
              {showBooking ? "View Scheduled" : "Book New Appointment"}
            </Button>
          )}
        </div>

        {/* Booking Section (Patient Only) */}
        {role === "patient" && showBooking && (
          <Card className="border-border/60 shadow-card animate-in fade-in-50">
            <CardHeader>
              <CardTitle className="text-xl">Schedule a Consultation</CardTitle>
              <CardDescription>
                Select a certified healthcare specialist, date, and preferred time slot.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleBookAppointment} className="space-y-6">
                {/* Doctor Selection */}
                <div className="space-y-3">
                  <Label>Select Healthcare Provider</Label>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {doctors.map((doc) => (
                      <div
                        key={doc.id}
                        onClick={() => setSelectedDoctorId(doc.id)}
                        className={cn(
                          "p-4 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between",
                          selectedDoctorId === doc.id
                            ? "border-primary bg-primary/5 shadow-sm"
                            : "border-border/60 hover:border-primary/40 bg-card"
                        )}
                      >
                        <div className="flex items-start gap-3">
                          <div className="p-2 rounded-lg bg-primary/10 text-primary">
                            <Stethoscope className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="font-bold text-sm">{doc.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {doc.specialty || "General Physician"}
                            </p>
                            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                              <Building className="w-3 h-3" />
                              {doc.hospital || "Medical Center"}
                            </p>
                          </div>
                        </div>
                        {selectedDoctorId === doc.id && (
                          <div className="mt-3 flex items-center text-xs font-semibold text-primary">
                            <CheckCircle2 className="w-4 h-4 mr-1" /> Selected Doctor
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Date and Time */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="date">Appointment Date</Label>
                    <Input
                      id="date"
                      type="date"
                      value={appointmentDate}
                      onChange={(e) => setAppointmentDate(e.target.value)}
                      min={new Date().toISOString().split("T")[0]}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Time Slot</Label>
                    <div className="grid grid-cols-3 gap-2">
                      {timeSlots.map((slot) => (
                        <Button
                          key={slot}
                          type="button"
                          variant={appointmentTime === slot ? "default" : "outline"}
                          size="sm"
                          onClick={() => setAppointmentTime(slot)}
                          className="text-xs"
                        >
                          <Clock className="w-3 h-3 mr-1" /> {slot}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Reason and Notes */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="reason">Reason for Visit</Label>
                    <Input
                      id="reason"
                      placeholder="e.g. Routine checkup, BP monitoring, Allergy review"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="notes">Additional Notes / Symptoms (Optional)</Label>
                    <Textarea
                      id="notes"
                      placeholder="Provide any relevant symptoms or questions..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={2}
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3">
                  <Button type="button" variant="outline" onClick={() => setShowBooking(false)}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={submitting}
                    className="bg-gradient-primary text-primary-foreground shadow-elegant hover:opacity-95"
                  >
                    {submitting ? "Submitting..." : "Confirm & Schedule Appointment"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Appointments List */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold tracking-tight">
              {role === "doctor" ? "Scheduled Consultations" : "Your Consultation History"}
            </h2>
            <Badge variant="outline" className="font-semibold">
              {appointments.length} Total
            </Badge>
          </div>

          {loading ? (
            <div className="text-center py-12 text-muted-foreground">Loading appointments...</div>
          ) : appointments.length === 0 ? (
            <Card className="border-border/60 shadow-card">
              <CardContent className="py-12 text-center">
                <CalendarIcon className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-semibold mb-2">No appointments scheduled</h3>
                <p className="text-muted-foreground mb-4">
                  {role === "doctor"
                    ? "Patient bookings will appear here once requested."
                    : "Schedule a consultation with a certified doctor to get started."}
                </p>
                {role === "patient" && (
                  <Button
                    onClick={() => setShowBooking(true)}
                    className="bg-gradient-primary text-primary-foreground shadow-elegant hover:opacity-95"
                  >
                    Schedule First Appointment
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {appointments.map((appt) => (
                <Card
                  key={appt.id}
                  className="border-border/60 shadow-card hover:shadow-elegant transition-shadow"
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
                          <Stethoscope className="w-5 h-5" />
                        </div>
                        <div>
                          <CardTitle className="text-base">
                            {role === "doctor" ? appt.patient_name : appt.doctor_name}
                          </CardTitle>
                          <CardDescription className="text-xs">
                            {role === "doctor" ? "Patient Consultation" : "Attending Specialist"}
                          </CardDescription>
                        </div>
                      </div>
                      <Badge
                        className={cn(
                          "capitalize font-semibold",
                          appt.status === "confirmed" && "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
                          appt.status === "pending" && "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
                          appt.status === "completed" && "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
                          appt.status === "cancelled" && "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                        )}
                        variant="outline"
                      >
                        {appt.status}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-center gap-4 text-xs text-muted-foreground bg-muted/30 p-2.5 rounded-lg">
                      <span className="flex items-center gap-1">
                        <CalendarIcon className="w-3.5 h-3.5 text-primary" />
                        {appt.appointment_date}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-primary" />
                        {appt.appointment_time}
                      </span>
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-muted-foreground">Reason</p>
                      <p className="text-sm font-medium">{appt.reason}</p>
                    </div>

                    {appt.notes && (
                      <div>
                        <p className="text-xs font-semibold text-muted-foreground">Notes</p>
                        <p className="text-xs text-muted-foreground">{appt.notes}</p>
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="flex items-center justify-end gap-2 pt-2 border-t">
                      {role === "doctor" && appt.status === "pending" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/10"
                          onClick={() => handleUpdateStatus(appt.id, "confirmed")}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Confirm
                        </Button>
                      )}
                      {role === "doctor" && appt.status === "confirmed" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs text-blue-600 border-blue-500/30 hover:bg-blue-500/10"
                          onClick={() => handleUpdateStatus(appt.id, "completed")}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Complete
                        </Button>
                      )}
                      {(appt.status === "pending" || appt.status === "confirmed") && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 text-xs text-rose-500 hover:text-rose-600 hover:bg-rose-500/10"
                          onClick={() => handleUpdateStatus(appt.id, "cancelled")}
                        >
                          <XCircle className="w-3.5 h-3.5 mr-1" /> Cancel
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
