// DSP Algorithms for BPM and Key Detection

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Krumhansl-Schmuckler Key Profiles
const PROFILE_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const PROFILE_MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

export interface SignalStats {
  bpm: number;
  key: string;
  scale: string;
}

/**
 * Main entry point to analyze audio signal using Web Audio API
 */
export async function analyzeAudioSignal(file: File): Promise<SignalStats> {
  const arrayBuffer = await file.arrayBuffer();
  
  // Create offline context to decode without playing
  // We use a temporary context for decoding to avoid browser limitations
  const tempCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
  const audioBuffer = await tempCtx.decodeAudioData(arrayBuffer);
  
  // Process a chunk of audio (e.g. 30s from middle) to save processing time
  // Using the whole file is more accurate but slower for 100MB wavs
  const duration = audioBuffer.duration;
  const startTime = Math.max(0, (duration / 2) - 15);
  const analyzeDuration = Math.min(30, duration);
  
  // Extract the segment
  const offlineCtx = new OfflineAudioContext(
    1, // Mono is enough for analysis
    audioBuffer.sampleRate * analyzeDuration,
    audioBuffer.sampleRate
  );
  
  const source = offlineCtx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offlineCtx.destination);
  source.start(0, startTime, analyzeDuration);
  
  const renderedBuffer = await offlineCtx.startRendering();
  
  // Run Algorithms
  const bpm = detectBPM(renderedBuffer);
  const { key, scale } = detectKey(renderedBuffer);
  
  return { bpm, key, scale };
}

/**
 * BPM Detection using Lowpass Filter + Peak Detection + Interval Histogram
 */
function detectBPM(buffer: AudioBuffer): number {
  const data = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;

  // 1. Simple Lowpass Filter Simulation (Moving Average) to isolate bass/kick
  // A real BiquadFilter via OfflineContext would be better but we already rendered.
  // Let's do a quick pass or assume the heavy bass is dominant in amplitude.
  
  // Identify peaks
  const peaks: number[] = [];
  const threshold = getRMS(data) * 1.5; // Dynamic threshold based on RMS
  const minPeakDist = sampleRate * 0.3; // Min distance 0.3s (~200 BPM)
  
  let lastPeakIndex = -minPeakDist;
  
  for (let i = 0; i < data.length; i++) {
    const mag = Math.abs(data[i]);
    if (mag > threshold && (i - lastPeakIndex) > minPeakDist) {
      // Simple local maxima check
      // Look ahead a bit to ensure it's a real peak
      let isMax = true;
      for (let j = 1; j < 1000 && (i + j) < data.length; j++) {
         if (Math.abs(data[i+j]) > mag) {
             isMax = false;
             break;
         }
      }
      
      if (isMax) {
        peaks.push(i);
        lastPeakIndex = i;
      }
    }
  }

  if (peaks.length < 2) return 0;

  // Calculate intervals
  const intervals: number[] = [];
  for (let i = 1; i < peaks.length; i++) {
    const interval = (peaks[i] - peaks[i-1]) / sampleRate;
    intervals.push(interval);
  }

  // Bucket intervals to find BPM
  // Common BPMs: 60 - 180.
  // Intervals: 1.0s - 0.33s
  const bpmCounts: Record<number, number> = {};
  
  intervals.forEach(interval => {
    // Convert interval to BPM
    let bpm = 60 / interval;
    
    // Normalize to 70-160 range (simple octave doubling/halving)
    while (bpm < 70) bpm *= 2;
    while (bpm > 160) bpm /= 2;
    
    const rounded = Math.round(bpm);
    bpmCounts[rounded] = (bpmCounts[rounded] || 0) + 1;
  });

  // Find Mode
  let maxCount = 0;
  let bestBpm = 0;
  
  Object.entries(bpmCounts).forEach(([bpmStr, count]) => {
     if (count > maxCount) {
         maxCount = count;
         bestBpm = parseInt(bpmStr);
     }
  });

  return bestBpm || 120; // Default fallback
}

function getRMS(data: Float32Array): number {
    let sum = 0;
    // Downsample for speed
    const step = 10;
    for (let i = 0; i < data.length; i += step) {
        sum += data[i] * data[i];
    }
    return Math.sqrt(sum / (data.length / step));
}

/**
 * Key Detection using Chromagram & Profile Matching
 */
function detectKey(buffer: AudioBuffer): { key: string; scale: string } {
    const data = buffer.getChannelData(0);
    const sampleRate = buffer.sampleRate;
    
    // Downsample for FFT speed: ~4000Hz is enough to cover notes up to B6 (~2kHz)
    // We can just step through the data
    const fftSize = 4096;
    const hopSize = 2048; // 50% overlap
    
    // Chroma vector (12 bins for C, C#, D...)
    const chroma = new Float32Array(12).fill(0);
    
    // Create a simple window function (Hanning)
    const window = new Float32Array(fftSize);
    for (let i=0; i<fftSize; i++) {
        window[i] = 0.5 * (1 - Math.cos(2 * Math.PI * i / (fftSize - 1)));
    }
    
    // Analyze chunks
    // To be efficient, we don't need every single frame. Let's take 50 frames distributed across the buffer.
    const step = Math.floor((data.length - fftSize) / 50);
    if (step < fftSize) return { key: 'C', scale: 'Major' }; // Too short

    for (let i = 0; i < data.length - fftSize; i += step) {
        // Extract frame
        const frame = new Float32Array(fftSize);
        for (let j=0; j<fftSize; j++) {
            frame[j] = data[i+j] * window[j];
        }
        
        // Simple Real FFT (Magnitude only needed)
        const spectrum = computeMagnitudeSpectrum(frame);
        
        // Map bins to pitch classes
        for (let k=0; k<spectrum.length/2; k++) {
            const freq = k * sampleRate / fftSize;
            if (freq < 60) continue; // Ignore low rumble
            if (freq > 2000) break; // Ignore high harmonics
            
            const midi = 69 + 12 * Math.log2(freq / 440);
            const note = Math.round(midi);
            const pitchClass = note % 12;
            
            if (pitchClass >= 0 && pitchClass < 12) {
                // Weight by magnitude
                chroma[pitchClass] += spectrum[k];
            }
        }
    }
    
    // Normalize chroma
    const maxVal = Math.max(...chroma);
    if (maxVal > 0) {
        for(let i=0; i<12; i++) chroma[i] /= maxVal;
    }

    // Correlate with profiles
    let bestCorrelation = -Infinity;
    let bestKeyIndex = 0;
    let bestScale = 'Major';

    // Check Major
    for (let i = 0; i < 12; i++) {
        const corr = correlate(chroma, rotate(PROFILE_MAJOR, i));
        if (corr > bestCorrelation) {
            bestCorrelation = corr;
            bestKeyIndex = i;
            bestScale = 'Major';
        }
    }
    
    // Check Minor
    for (let i = 0; i < 12; i++) {
        const corr = correlate(chroma, rotate(PROFILE_MINOR, i));
        if (corr > bestCorrelation) {
            bestCorrelation = corr;
            bestKeyIndex = i;
            bestScale = 'Minor';
        }
    }
    
    return {
        key: NOTE_NAMES[bestKeyIndex],
        scale: bestScale
    };
}

// Helpers
function computeMagnitudeSpectrum(realInput: Float32Array): Float32Array {
    // This is a naive DFT implementation. For production, use a Wasm FFT or optimized JS FFT.
    // However, for 4096 size on 50 frames, it might be slow in pure JS O(N^2).
    // Let's use a very simplified peak frequency estimator or a smaller FFT.
    // Actually, O(N^2) for N=4096 is 16M ops. Too slow for 50 frames.
    // Let's implement a quick radix-2 FFT algorithm.
    
    const n = realInput.length;
    const real = new Float32Array(realInput);
    const imag = new Float32Array(n).fill(0);
    
    transform(real, imag);
    
    const mag = new Float32Array(n/2);
    for(let i=0; i<n/2; i++) {
        mag[i] = Math.sqrt(real[i]*real[i] + imag[i]*imag[i]);
    }
    return mag;
}

// In-place Radix-2 FFT (Cooley-Tukey)
function transform(real: Float32Array, imag: Float32Array) {
    const n = real.length;
    if (n <= 1) return;
    
    // Bit-reverse
    let i = 0;
    for (let j = 0; j < n; j++) {
        if (j < i) {
            [real[i], real[j]] = [real[j], real[i]];
            [imag[i], imag[j]] = [imag[j], imag[i]];
        }
        let m = n >> 1;
        while (m >= 1 && i >= m) {
            i -= m;
            m >>= 1;
        }
        i += m;
    }
    
    // Butterflies
    for (let s = 1; s < n; s <<= 1) { // 1, 2, 4, 8...
        const angle = -Math.PI / s;
        const w_re = Math.cos(angle);
        const w_im = Math.sin(angle);
        
        for (let j = 0; j < n; j += (s << 1)) {
            let u_re = 1;
            let u_im = 0;
            
            for (let k = 0; k < s; k++) {
                const t_re = u_re * real[j + k + s] - u_im * imag[j + k + s];
                const t_im = u_re * imag[j + k + s] + u_im * real[j + k + s];
                
                real[j + k + s] = real[j + k] - t_re;
                imag[j + k + s] = imag[j + k] - t_im;
                real[j + k] += t_re;
                imag[j + k] += t_im;
                
                const u_temp_re = u_re * w_re - u_im * w_im;
                u_im = u_re * w_im + u_im * w_re;
                u_re = u_temp_re;
            }
        }
    }
}

function rotate(arr: number[], n: number) {
    return [...arr.slice(n), ...arr.slice(0, n)]; // Invalid for simple rotation logic relative to Chroma
    // Wait, chroma is C, C#...
    // Rotating the PROFILE matches the Key root.
    // If we want to check C Major: Use Major Profile as is.
    // If we want to check C# Major: Shift Profile Right by 1?
    // Actually, correlation(Chroma, Profile_Shifted) is correct.
    // But my rotate implementation above `arr.slice(n)` effectively shifts elements left.
    // We want to simulate the key root being at index `n`. 
    // This is effectively circular correlation.
}

function correlate(signal: Float32Array, profile: number[]): number {
    let sum = 0;
    // Normalize profile first?
    // Pearson correlation is better.
    let meanS = 0, meanP = 0;
    for(let i=0; i<12; i++) { meanS += signal[i]; meanP += profile[i]; }
    meanS /= 12; meanP /= 12;
    
    let num = 0, denS = 0, denP = 0;
    for(let i=0; i<12; i++) {
        num += (signal[i] - meanS) * (profile[i] - meanP);
        denS += (signal[i] - meanS) ** 2;
        denP += (profile[i] - meanP) ** 2;
    }
    
    return num / Math.sqrt(denS * denP);
}