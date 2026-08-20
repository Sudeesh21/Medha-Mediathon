/**
 * Unified Frontend API Client
 * Single source of truth for all backend API calls
 * Automatically injects JWT tokens in Authorization headers
 */

import axios, { AxiosError } from "axios";
import { toast } from "sonner";
import { getToken, clearAuth } from "@/lib/auth-state";

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

/**
 * Create axios instance with automatic JWT injection
 */
const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 30000,
});

// Request interceptor: inject JWT token
apiClient.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor: handle auth errors
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const status = error.response?.status;

    if (status === 401) {
      clearAuth();
      toast.error("Session expired. Please sign in again.");
      window.location.href = "/login";
    } else if (status === 403) {
      toast.error("Access denied. You do not have permission.");
    } else if (status === 404) {
      // Silently handle 404
    } else if (status && status >= 500) {
      toast.error("Server error. Please try again later.");
    }

    return Promise.reject(error);
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// TYPE DEFINITIONS
// ─────────────────────────────────────────────────────────────────────────────

export interface User {
  id: number;
  name: string;
  email: string;
  role: "patient" | "doctor" | "admin" | string;
  phone?: string;
  date_of_birth?: string;
  gender?: string;
  blood_group?: string;
  address?: string;
  emergency_contact?: string;
  emergency_phone?: string;
  allergies?: string;
  medical_conditions?: string;
  current_medications?: string;
  insurance_provider?: string;
  insurance_id?: string;
  specialty?: string;
  hospital?: string;
  license_id?: string;
  experience_years?: string;
}

export interface AuthResponse {
  token: string;
  role: string;
  user_id: number;
}

export interface TreatmentNote {
  id: number;
  record_id: number;
  doctor_id: number;
  doctor_name: string;
  note: string;
  created_at?: string;
}

export interface MedicalRecord {
  id: number;
  patient_id: number;
  record_name: string;
  record_type: string;
  file_path: string;
  file_hash?: string;
  blockchain_tx_hash?: string;
  is_verified?: boolean;
  doctor_name: string;
  hospital: string;
  record_date: string;
  description: string;
  notes: string;
  encryption_key?: string;
  treatment_notes?: TreatmentNote[];
}

export interface AccessRequest {
  id: number;
  patient_id: number;
  doctor_id: number;
  doctor_name?: string;
  doctor_email?: string;
  patient_name?: string;
  patient_email?: string;
  status: string;
  requested_at?: string;
}

export interface Patient {
  id: number;
  name: string;
  email: string;
  phone?: string;
  blood_group?: string;
  allergies?: string;
  medical_conditions?: string;
}

export interface Appointment {
  id: number;
  patient_id: number;
  doctor_id: number;
  doctor_name: string;
  patient_name: string;
  appointment_date: string;
  appointment_time: string;
  reason: string;
  status: "pending" | "confirmed" | "completed" | "cancelled" | string;
  notes?: string;
  created_at?: string;
}

export interface AIResponse {
  reply: string;
}

export interface RecordVerifyResponse {
  record_id: number;
  is_valid: boolean;
  server_hash: string;
  client_hash: string;
  message: string;
}

// Legacy interface names for compatibility
export type TokenResponse = AuthResponse;
export type UserResponse = User;
export type RecordResponse = MedicalRecord;
export type AccessRequestResponse = AccessRequest;
export type PatientResponse = Patient;

// ─────────────────────────────────────────────────────────────────────────────
// AUTH ENDPOINTS
// ─────────────────────────────────────────────────────────────────────────────

const authAPI = {
  /**
   * Register a new user
   */
  register: async (
    name: string,
    email: string,
    password: string,
    role: string,
    extraProfile?: Partial<User>
  ): Promise<User> => {
    const response = await apiClient.post("/api/register", {
      name,
      email,
      password,
      role,
      ...extraProfile,
    });
    return response.data;
  },

  /**
   * Login user
   */
  login: async (email: string, password: string): Promise<AuthResponse> => {
    const response = await apiClient.post("/api/login", { email, password });
    return response.data;
  },

  /**
   * Get current user profile
   */
  getProfile: async (): Promise<User> => {
    const response = await apiClient.get("/api/profile");
    return response.data;
  },

  /**
   * Update current user profile
   */
  updateProfile: async (data: Partial<User>): Promise<User> => {
    const response = await apiClient.put("/api/profile", data);
    return response.data;
  },

  /**
   * Get list of certified doctors
   */
  getDoctors: async (): Promise<User[]> => {
    const response = await apiClient.get("/api/doctors");
    return response.data;
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// RECORDS ENDPOINTS
// ─────────────────────────────────────────────────────────────────────────────

const recordsAPI = {
  /**
   * Upload an encrypted medical record
   * Expects FormData with: file (binary), title, record_type, iv, doctor_name, hospital, record_date, description
   */
  upload: async (formData: FormData): Promise<MedicalRecord> => {
    const response = await apiClient.post("/api/records/upload", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
    return response.data;
  },

  /**
   * Get all records for a specific patient
   * Requires role authorization (own records or approved access)
   */
  getPatientRecords: async (patientId: number): Promise<MedicalRecord[]> => {
    const response = await apiClient.get(`/api/records/${patientId}`);
    return response.data;
  },

  /**
   * Get records (legacy name for compatibility)
   */
  getRecords: async (patientId: number): Promise<MedicalRecord[]> => {
    return recordsAPI.getPatientRecords(patientId);
  },

  /**
   * Download encrypted record file
   * Returns Blob with X-IV and X-Hash headers
   */
  downloadRecord: async (recordId: number): Promise<Blob> => {
    const response = await apiClient.get(`/api/records/${recordId}/download`, {
      responseType: "blob",
    });
    return response.data;
  },

  /**
   * Download encrypted record along with all crypto headers in a single call
   */
  downloadRecordWithDetails: async (
    recordId: number
  ): Promise<{ blob: Blob; iv: string; fileHash: string; txHash: string; filename: string; key?: string }> => {
    const response = await apiClient.get(`/api/records/${recordId}/download`, {
      responseType: "blob",
    });
    const disposition = response.headers["content-disposition"] || "";
    let fname = `record_${recordId}.bin`;
    if (disposition.includes("filename=")) {
      fname = disposition.split("filename=")[1].replace(/["']/g, "");
    }
    return {
      blob: response.data,
      iv: response.headers["x-iv"] || "",
      fileHash: response.headers["x-hash"] || "",
      txHash: response.headers["x-blockchain-tx"] || "",
      filename: fname,
      key: response.headers["x-key"] || "",
    };
  },

  /**
   * Get IV from response headers (used after download)
   */
  getRecordIV: async (recordId: number): Promise<string> => {
    const response = await apiClient.get(`/api/records/${recordId}/download`, {
      responseType: "blob",
    });
    return response.headers["x-iv"] || "";
  },

  /**
   * Add treatment note to record (doctor only)
   */
  addTreatmentNote: async (recordId: number, note: string): Promise<TreatmentNote> => {
    const response = await apiClient.post(`/api/records/${recordId}/notes`, { note });
    return response.data;
  },

  /**
   * Get treatment notes for a record
   */
  getTreatmentNotes: async (recordId: number): Promise<TreatmentNote[]> => {
    const response = await apiClient.get(`/api/records/${recordId}/notes`);
    return response.data;
  },

  /**
   * Verify file hash against blockchain / server registry
   */
  verifyHash: async (recordId: number, clientHash: string): Promise<RecordVerifyResponse> => {
    const response = await apiClient.post(`/api/records/${recordId}/verify`, {
      client_hash: clientHash,
    });
    return response.data;
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// ACCESS ENDPOINTS
// ─────────────────────────────────────────────────────────────────────────────

const accessAPI = {
  /**
   * Request access to a patient's records (doctor only)
   */
  requestAccess: async (patientId: number): Promise<AccessRequest> => {
    const response = await apiClient.post("/api/request-access", {
      patient_id: patientId,
    });
    return response.data;
  },

  /**
   * Approve an access request (patient only)
   */
  approveRequest: async (requestId: number): Promise<AccessRequest> => {
    const response = await apiClient.post(`/api/approve/${requestId}`);
    return response.data;
  },

  /**
   * Approve (legacy name for compatibility)
   */
  approve: async (requestId: number): Promise<AccessRequest> => {
    return accessAPI.approveRequest(requestId);
  },

  /**
   * Reject an access request (patient only)
   */
  rejectRequest: async (requestId: number): Promise<AccessRequest> => {
    const response = await apiClient.post(`/api/reject/${requestId}`);
    return response.data;
  },

  /**
   * Reject (legacy name for compatibility)
   */
  reject: async (requestId: number): Promise<AccessRequest> => {
    return accessAPI.rejectRequest(requestId);
  },

  /**
   * Revoke access (patient only)
   */
  revokeRequest: async (requestId: number): Promise<AccessRequest> => {
    const response = await apiClient.post(`/api/revoke/${requestId}`);
    return response.data;
  },

  /**
   * Get my access requests
   */
  getMyRequests: async (): Promise<AccessRequest[]> => {
    const response = await apiClient.get("/api/my-requests");
    return response.data;
  },

  /**
   * Search for patients by name or email (doctor only)
   */
  searchPatients: async (query: string): Promise<Patient[]> => {
    if (!query || query.length < 2) {
      return [];
    }
    try {
      const response = await apiClient.get("/api/search-patients", {
        params: { q: query },
      });
      return response.data;
    } catch {
      return [];
    }
  },

  /**
   * Get list of patients who have approved access (doctor only)
   */
  getMyPatients: async (): Promise<Patient[]> => {
    const response = await apiClient.get("/api/my-patients");
    return response.data;
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// APPOINTMENTS ENDPOINTS
// ─────────────────────────────────────────────────────────────────────────────

const appointmentsAPI = {
  /**
   * Book a new appointment
   */
  create: async (data: {
    doctor_id: number;
    appointment_date: string;
    appointment_time: string;
    reason?: string;
    notes?: string;
  }): Promise<Appointment> => {
    const response = await apiClient.post("/api/appointments", data);
    return response.data;
  },

  /**
   * Get all appointments for current user
   */
  getAll: async (): Promise<Appointment[]> => {
    const response = await apiClient.get("/api/appointments");
    return response.data;
  },

  /**
   * Update appointment status (e.g. confirmed / completed / cancelled)
   */
  updateStatus: async (
    appointmentId: number,
    status: "confirmed" | "completed" | "cancelled" | string
  ): Promise<Appointment> => {
    const response = await apiClient.patch(`/api/appointments/${appointmentId}/status`, {
      status,
    });
    return response.data;
  },
};

export interface ClinicalMetric {
  label: string;
  value: string;
  status: "normal" | "abnormal" | "attention" | string;
}

export interface RecordAnalysis {
  title: string;
  summary: string;
  risk_level: "normal" | "attention" | "critical" | string;
  key_findings: string[];
  clinical_metrics: ClinicalMetric[];
  recommendations: string[];
  voice_script: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// AI ENDPOINTS
// ─────────────────────────────────────────────────────────────────────────────

const aiAPI = {
  /**
   * Chat with AI assistant (backend proxy)
   * API key is never exposed to browser
   */
  chat: async (message: string): Promise<AIResponse> => {
    const response = await apiClient.post("/api/ai/chat", {
      message,
    });
    return response.data;
  },

  /**
   * Analyze medical record content and generate clinical insights and voice narration
   */
  analyzeRecord: async (params: {
    record_name: string;
    record_type: string;
    content_text?: string;
    patient_info?: string;
    record_id?: number;
  }): Promise<RecordAnalysis> => {
    const response = await apiClient.post("/api/ai/analyze-record", params);
    return response.data;
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// EXPORT MAIN API OBJECT
// ─────────────────────────────────────────────────────────────────────────────

export const api = {
  auth: authAPI,
  records: recordsAPI,
  access: accessAPI,
  appointments: appointmentsAPI,
  ai: aiAPI,
  // Compatibility
  profile: {
    getProfile: authAPI.getProfile,
    updateProfile: authAPI.updateProfile,
  },
};

export default api;

