import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sparkles,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Square,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Activity,
  Bot,
  Gauge,
} from "lucide-react";
import { api, type RecordAnalysis } from "@/lib/api";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface AiReportNarratorProps {
  recordName: string;
  recordType: string;
  contentText?: string;
  patientInfo?: string;
  recordId?: number;
  autoAnalyze?: boolean;
}

export function AiReportNarrator({
  recordName,
  recordType,
  contentText,
  patientInfo,
  recordId,
  autoAnalyze = true,
}: AiReportNarratorProps) {
  const [analysis, setAnalysis] = useState<RecordAnalysis | null>(null);
  const [loading, setLoading] = useState(false);

  // Speech Synthesis States
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [isMuted, setIsMuted] = useState(false);

  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Trigger analysis when record changes
  useEffect(() => {
    if (autoAnalyze && recordName) {
      handleAnalyze();
    }

    return () => {
      stopVoice();
    };
  }, [recordName, recordId, contentText]);

  const handleAnalyze = async () => {
    stopVoice();
    setLoading(true);
    try {
      const data = await api.ai.analyzeRecord({
        record_name: recordName,
        record_type: recordType,
        content_text: contentText,
        patient_info: patientInfo,
        record_id: recordId,
      });
      setAnalysis(data);
    } catch (err) {
      console.error("AI Analysis error:", err);
      toast.error("Failed to generate AI health summary.");
    } finally {
      setLoading(false);
    }
  };

  // Speech Controls using Web Speech API
  const playVoice = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      toast.error("Voice synthesis is not supported on this browser.");
      return;
    }

    if (isPaused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
      setIsSpeaking(true);
      return;
    }

    window.speechSynthesis.cancel();

    if (!analysis?.voice_script) return;

    const utterance = new SpeechSynthesisUtterance(analysis.voice_script);
    utterance.rate = playbackRate;
    utterance.pitch = 1.0;

    // Pick a natural sounding English voice if available
    const voices = window.speechSynthesis.getVoices();
    const naturalVoice = voices.find(
      (v) =>
        (v.lang.startsWith("en") && (v.name.includes("Google") || v.name.includes("Natural") || v.name.includes("Samantha") || v.name.includes("Daniel"))) ||
        v.lang === "en-US" ||
        v.lang === "en-GB"
    );
    if (naturalVoice) {
      utterance.voice = naturalVoice;
    }

    utterance.onstart = () => {
      setIsSpeaking(true);
      setIsPaused(false);
    };

    utterance.onend = () => {
      setIsSpeaking(false);
      setIsPaused(false);
    };

    utterance.onerror = () => {
      setIsSpeaking(false);
      setIsPaused(false);
    };

    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  };

  const pauseVoice = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.pause();
      setIsPaused(true);
      setIsSpeaking(false);
    }
  };

  const stopVoice = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setIsPaused(false);
    }
  };

  const toggleRate = () => {
    const nextRate = playbackRate === 1.0 ? 1.25 : playbackRate === 1.25 ? 1.5 : 1.0;
    setPlaybackRate(nextRate);
    if (isSpeaking) {
      stopVoice();
      setTimeout(() => playVoice(), 150);
    }
  };

  return (
    <Card className="border-primary/30 bg-gradient-to-br from-primary/5 via-background to-info/5 shadow-md overflow-hidden animate-in fade-in-50 duration-300">
      <CardHeader className="pb-3 border-b border-primary/10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-gradient-primary flex items-center justify-center shadow-sm">
              <Bot className="h-4 w-4 text-primary-foreground" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-sm font-bold tracking-tight">AI Health Assistant</CardTitle>
                <Badge variant="outline" className="text-[10px] border-primary/30 bg-primary/10 text-primary py-0 px-1.5">
                  Voice & Clinical
                </Badge>
              </div>
              <CardDescription className="text-xs">
                Real-time report analysis & audio narration
              </CardDescription>
            </div>
          </div>

          <Button
            size="sm"
            variant="ghost"
            onClick={handleAnalyze}
            disabled={loading}
            className="h-8 w-8 p-0 text-muted-foreground hover:text-primary"
            title="Re-analyze document"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin text-primary")} />
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {loading ? (
          <div className="py-8 text-center space-y-3">
            <div className="inline-flex items-center justify-center p-3 rounded-full bg-primary/10 animate-pulse">
              <Activity className="h-6 w-6 text-primary animate-spin" />
            </div>
            <p className="text-xs font-medium text-muted-foreground">
              Analyzing medical indicators and generating voice summary...
            </p>
          </div>
        ) : analysis ? (
          <>
            {/* Audio Player Bar */}
            <div className="p-3 rounded-xl bg-background border border-primary/20 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Volume2 className="h-4 w-4 text-primary" /> Audio Narration
                  </span>
                  {isSpeaking && (
                    <span className="flex items-center gap-1 text-[10px] text-primary font-mono font-medium">
                      Speaking...
                    </span>
                  )}
                </div>

                {/* Animated Equalizer Waves */}
                <div className="flex items-center gap-0.5 h-4 px-2">
                  {[40, 75, 100, 60, 90, 45, 80].map((height, i) => (
                    <span
                      key={i}
                      className={cn(
                        "w-0.5 rounded-full bg-primary transition-all duration-200",
                        isSpeaking ? "animate-pulse" : "opacity-30"
                      )}
                      style={{
                        height: isSpeaking ? `${height}%` : "30%",
                        animationDelay: `${i * 120}ms`,
                      }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                {!isSpeaking ? (
                  <Button
                    size="sm"
                    onClick={playVoice}
                    className="flex-1 bg-gradient-primary text-primary-foreground h-8 text-xs font-medium shadow-sm hover:opacity-95 gap-1.5"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    {isPaused ? "Resume Narration" : "Listen to AI Summary"}
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={pauseVoice}
                    className="flex-1 h-8 text-xs font-medium gap-1.5 border-primary/30 text-primary"
                  >
                    <Pause className="h-3.5 w-3.5 fill-current" />
                    Pause
                  </Button>
                )}

                {(isSpeaking || isPaused) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={stopVoice}
                    className="h-8 px-2.5 text-xs text-muted-foreground hover:text-destructive"
                    title="Stop Audio"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </Button>
                )}

                <Button
                  size="sm"
                  variant="outline"
                  onClick={toggleRate}
                  className="h-8 px-2 text-[11px] font-mono border-muted text-muted-foreground"
                  title="Playback Speed"
                >
                  {playbackRate}x
                </Button>
              </div>
            </div>

            {/* Risk Assessment & Title */}
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-foreground">{analysis.title}</p>
                <p className="text-[11px] text-muted-foreground">MedVault Clinical Engine</p>
              </div>
              <Badge
                className={cn(
                  "text-[11px] font-semibold capitalize",
                  analysis.risk_level === "normal" && "bg-emerald-500 text-white",
                  analysis.risk_level === "attention" && "bg-amber-500 text-white",
                  analysis.risk_level === "critical" && "bg-destructive text-white"
                )}
              >
                {analysis.risk_level === "normal" ? (
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                ) : (
                  <AlertTriangle className="h-3 w-3 mr-1" />
                )}
                {analysis.risk_level} status
              </Badge>
            </div>

            {/* Short Clinical Summary */}
            <div className="p-3 rounded-lg bg-card border text-xs leading-relaxed text-foreground/90 font-sans">
              {analysis.summary}
            </div>

            {/* Clinical Metrics */}
            {analysis.clinical_metrics && analysis.clinical_metrics.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <Gauge className="h-3 w-3 text-primary" /> Key Biometrics
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {analysis.clinical_metrics.map((m, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded-lg bg-background border flex items-center justify-between text-xs"
                    >
                      <span className="text-muted-foreground font-medium">{m.label}</span>
                      <span className="font-bold text-foreground font-mono">{m.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Key Clinical Findings */}
            {analysis.key_findings && analysis.key_findings.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Clinical Observations
                </p>
                <ul className="space-y-1 text-xs text-foreground/90">
                  {analysis.key_findings.map((finding, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                      <span>{finding}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Recommendations */}
            {analysis.recommendations && analysis.recommendations.length > 0 && (
              <div className="p-2.5 rounded-lg bg-info/10 border border-info/20 text-xs space-y-1 text-info-foreground">
                <p className="font-semibold text-info flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" /> Next Steps & Recommendations
                </p>
                <ul className="list-disc list-inside space-y-0.5 text-foreground/80 pl-1 text-[11px]">
                  {analysis.recommendations.map((rec, idx) => (
                    <li key={idx}>{rec}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <div className="text-center py-4">
            <Button size="sm" onClick={handleAnalyze} className="bg-primary text-xs">
              <Sparkles className="h-3.5 w-3.5 mr-1.5" /> Analyze Document with AI
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
