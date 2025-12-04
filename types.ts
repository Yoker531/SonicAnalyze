// Define the analysis result structure
export interface AudioAnalysis {
  bpm: number;
  key: string;
  scale: string; // e.g., Major, Minor
  
  // Bilingual fields
  genreEn: string;
  genreZh: string;
  
  moodEn: string;
  moodZh: string;
  
  instrumentationEn: string[];
  instrumentationZh: string[];
  
  mixingTipsEn: string;
  mixingTipsZh: string;
}

export interface AnalysisState {
  status: 'idle' | 'decoding' | 'analyzing' | 'success' | 'error';
  data: AudioAnalysis | null;
  error: string | null;
  fileName: string | null;
}

export enum FileType {
  MP3 = 'audio/mpeg',
  WAV = 'audio/wav',
  M4A = 'audio/mp4',
  X_M4A = 'audio/x-m4a',
  WEBM = 'audio/webm',
  OGG = 'audio/ogg'
}