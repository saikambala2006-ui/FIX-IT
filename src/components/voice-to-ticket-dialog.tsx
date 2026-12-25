'use client';

import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Project, SUPPORTED_TECHNOLOGIES, Ticket, TicketCategory, TicketPriority, User } from '@/lib/types';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Mic, Square, Upload, RotateCcw, LoaderCircle } from 'lucide-react';

const languages = [
  ['unknown', 'Automatic detection'],
  ['en-IN', 'English'],
  ['te-IN', 'Telugu'],
  ['hi-IN', 'Hindi'],
  ['bn-IN', 'Bengali'],
  ['ta-IN', 'Tamil'],
  ['mr-IN', 'Marathi'],
  ['gu-IN', 'Gujarati'],
  ['kn-IN', 'Kannada'],
  ['ml-IN', 'Malayalam'],
  ['pa-IN', 'Punjabi'],
  ['or-IN', 'Odia'],
];

type GeneratedTicket = {
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  reproduction_steps: string;
  expected_result: string;
  actual_result: string;
  department_or_technology: string;
  source?: string;
  warning?: string;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projects: Project[];
  developers: User[];
  onCreated: () => void;
};

export function VoiceToTicketDialog({ open, onOpenChange, projects, developers, onCreated }: Props) {
  const [language, setLanguage] = useState('unknown');
  const [recording, setRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const [audioUrl, setAudioUrl] = useState('');
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [processing, setProcessing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState('');
  const [generated, setGenerated] = useState<GeneratedTicket | null>(null);
  const [projectId, setProjectId] = useState('');
  const [assignedDevId, setAssignedDevId] = useState('');
  const [additional, setAdditional] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [voiceIdempotencyKey, setVoiceIdempotencyKey] = useState(() => crypto.randomUUID());
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!projectId && projects.length) setProjectId(projects[0].id);
  }, [projects, projectId]);

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const clearAudio = () => {
    setAudioBlob(null);
    setAudioUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return '';
    });
  };

  const setRecordedAudio = (blob: Blob) => {
    clearAudio();
    const mimeType = blob.type.toLowerCase().split(';')[0] || 'audio/webm';
    const normalizedBlob = new Blob([blob], { type: mimeType });
    setAudioBlob(normalizedBlob);
    setAudioUrl(URL.createObjectURL(normalizedBlob));
  };

  const stopRecording = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  const startRecording = async () => {
    setError('');
    clearAudio();
    setTranscript('');
    setGenerated(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const preferred = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '';
      const recorder = preferred ? new MediaRecorder(stream, { mimeType: preferred }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setRecordedAudio(blob);
        stream.getTracks().forEach((track) => track.stop());
        if (timerRef.current) clearInterval(timerRef.current);
        setRecording(false);
      };
      setDuration(0);
      setRecording(true);
      recorder.start();
      timerRef.current = setInterval(() => {
        setDuration((value) => {
          if (value >= 29) {
            stopRecording();
            return 30;
          }
          return value + 1;
        });
      }, 1000);
    } catch (e) {
      setError(e instanceof DOMException && e.name === 'NotAllowedError'
        ? 'Microphone permission was denied. Allow microphone access or upload an audio file.'
        : e instanceof Error ? e.message : 'Unable to start recording.');
    }
  };

  const uploadAudio = (file?: File) => {
    if (!file) return;
    const allowed = ['audio/wav', 'audio/x-wav', 'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/ogg', 'audio/webm'];
    const mimeType = file.type.toLowerCase().split(';')[0];
    if (!allowed.includes(mimeType) && !/\.(wav|mp3|m4a|ogg|webm)$/i.test(file.name)) {
      setError('Unsupported audio format. Use WAV, MP3, M4A, OGG, or WebM.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Audio file exceeds 10 MB.');
      return;
    }
    const probe = document.createElement('audio');
    const url = URL.createObjectURL(file);
    probe.src = url;
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 30.5) {
        setError('Audio must be 30 seconds or less.');
        URL.revokeObjectURL(url);
        return;
      }
      URL.revokeObjectURL(url);
      setError('');
      setRecordedAudio(file);
      setDuration(Number.isFinite(probe.duration) ? Math.round(probe.duration) : 0);
    };
  };

  const processAudio = async () => {
    if (!audioBlob) return;
    setProcessing(true);
    setError('');
    try {
      const form = new FormData();
      const mimeType = audioBlob.type.toLowerCase().split(';')[0];
      const extension = mimeType === 'audio/mpeg' ? 'mp3'
        : mimeType === 'audio/mp4' ? 'm4a'
        : mimeType === 'audio/ogg' ? 'ogg'
        : mimeType === 'audio/wav' || mimeType === 'audio/x-wav' ? 'wav'
        : 'webm';
      form.append('file', audioBlob, `voice-input.${extension}`);
      form.append('language_code', language);
      const transcription = await apiFetch<{ transcript: string }>('/voice/transcribe', { method: 'POST', body: form });
      setTranscript(transcription.transcript || '');
      const ticket = await apiFetch<GeneratedTicket>('/voice/generate', {
        method: 'POST',
        body: JSON.stringify({ transcript: transcription.transcript || '' }),
      });
      setGenerated(ticket);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Voice processing failed.');
    } finally {
      setProcessing(false);
    }
  };

  const reset = () => {
    clearAudio();
    setTranscript('');
    setGenerated(null);
    setDuration(0);
    setError('');
    setVoiceIdempotencyKey(crypto.randomUUID());
  };

  const createTicket = async () => {
    if (!generated || !projectId || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const description = [generated.description, additional.trim()].filter(Boolean).join('\n\n');
      await apiFetch('/tickets', {
        method: 'POST',
        body: JSON.stringify({
          title: generated.title,
          project_id: projectId,
          category: generated.category,
          priority: generated.priority,
          difficulty: 'INTERMEDIATE',
          assigned_developer_id: assignedDevId || null,
          description,
          problem_statement: generated.description,
          expected_behaviour: generated.expected_result,
          actual_behaviour: generated.actual_result,
          reproduction_steps: generated.reproduction_steps,
          technologies: SUPPORTED_TECHNOLOGIES.filter((tech) =>
            generated.department_or_technology.toLowerCase().includes(tech.toLowerCase())
          ),
          voice_idempotency_key: voiceIdempotencyKey,
        }),
      });
      onCreated();
      onOpenChange(false);
      reset();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Voice-to-Ticket</DialogTitle>
          <DialogDescription>Record or upload up to 30 seconds, review the transcription and confirm ticket details.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Supported language</Label>
              <select value={language} onChange={(e) => setLanguage(e.target.value)} className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs">
                {languages.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Recording</Label>
              <div className={`h-9 rounded-md border px-3 flex items-center text-xs ${recording ? 'border-red-500 text-red-400' : 'border-border text-muted-foreground'}`}>
                {recording && <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse mr-2" />}
                {recording ? `Recording ${duration}s / 30s` : `${duration}s`}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={startRecording} disabled={recording || processing}>
              <Mic className="w-4 h-4 mr-2" />Start Recording
            </Button>
            <Button type="button" variant="outline" onClick={stopRecording} disabled={!recording}>
              <Square className="w-4 h-4 mr-2" />Stop Recording
            </Button>
            <Label className="h-9 inline-flex items-center gap-2 rounded-md border border-border px-3 text-xs cursor-pointer">
              <Upload className="w-4 h-4" />Upload audio
              <input type="file" accept="audio/wav,audio/mpeg,audio/mp4,audio/ogg,audio/webm,.wav,.mp3,.m4a,.ogg,.webm" className="hidden" onChange={(e) => uploadAudio(e.target.files?.[0])} />
            </Label>
            {(audioUrl || audioBlob) && <Button type="button" variant="outline" onClick={reset}><RotateCcw className="w-4 h-4 mr-2" />Re-record</Button>}
          </div>

          {audioUrl && (
            <div className="rounded-md border border-border p-3">
              <audio controls src={audioUrl} className="w-full" />
              <Button type="button" size="sm" className="mt-3" onClick={processAudio} disabled={processing}>
                {processing ? <LoaderCircle className="w-4 h-4 mr-2 animate-spin" /> : null}
                {processing ? 'Processing...' : 'Transcribe & Generate Ticket'}
              </Button>
            </div>
          )}

          {error && <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</div>}
          {generated && generated.warning && <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">{generated.warning}</div>}

          {transcript && (
            <div className="space-y-1.5">
              <Label>Original transcription</Label>
              <Textarea value={transcript} readOnly rows={3} />
            </div>
          )}

          {generated && (
            <div className="space-y-3 rounded-lg border border-border p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Ticket Title</Label>
                  <Input value={generated.title} onChange={(e) => setGenerated({ ...generated, title: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <select value={generated.category} onChange={(e) => setGenerated({ ...generated, category: e.target.value as TicketCategory })} className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs">
                    {['BUG', 'FEATURE', 'IMPROVEMENT', 'TASK', 'API', 'DATABASE', 'UI/UX'].map((value) => <option key={value}>{value}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Priority</Label>
                  <select value={generated.priority} onChange={(e) => setGenerated({ ...generated, priority: e.target.value as TicketPriority })} className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs">
                    {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((value) => <option key={value}>{value}</option>)}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5"><Label>Description</Label><Textarea rows={3} value={generated.description} onChange={(e) => setGenerated({ ...generated, description: e.target.value })} /></div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Steps to Reproduce</Label><Textarea rows={3} value={generated.reproduction_steps} onChange={(e) => setGenerated({ ...generated, reproduction_steps: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>Expected Result</Label><Textarea rows={3} value={generated.expected_result} onChange={(e) => setGenerated({ ...generated, expected_result: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>Actual Result</Label><Textarea rows={3} value={generated.actual_result} onChange={(e) => setGenerated({ ...generated, actual_result: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>Department / Technology</Label><Textarea rows={3} value={generated.department_or_technology} onChange={(e) => setGenerated({ ...generated, department_or_technology: e.target.value })} /></div>
              </div>
              <div className="space-y-1.5"><Label>Additional Information</Label><Textarea rows={2} value={additional} onChange={(e) => setAdditional(e.target.value)} /></div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Project</Label><select value={projectId} onChange={(e) => setProjectId(e.target.value)} required className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs">{projects.map((project) => <option key={project.id} value={project.id}>{project.code} — {project.name}</option>)}</select></div>
                <div className="space-y-1.5"><Label>Assign Developer</Label><select value={assignedDevId} onChange={(e) => setAssignedDevId(e.target.value)} className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"><option value="">Unassigned (OPEN)</option>{developers.map((developer) => <option key={developer.id} value={developer.id}>{developer.name}</option>)}</select></div>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                <Button type="button" onClick={createTicket} disabled={submitting || !projectId}>{submitting ? 'Creating...' : 'Confirm & Create Ticket'}</Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
