import React, { useState, useRef, useCallback } from 'react';
import { analyzeAudioContent } from './services/geminiService';
import { analyzeAudioSignal } from './services/audioAnalysisService';
import { AudioAnalysis, AnalysisState } from './types';
import { Icons } from './constants';
import Visualizer from './components/Visualizer';
import ResultCard from './components/ResultCard';

const MAX_FILE_SIZE_MB = 100; 
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

const App: React.FC = () => {
  const [state, setState] = useState<AnalysisState>({
    status: 'idle',
    data: null,
    error: null,
    fileName: null,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setState(prev => ({ ...prev, error: `File too large. Limit is ${MAX_FILE_SIZE_MB}MB. / 文件过大，上限为 ${MAX_FILE_SIZE_MB}MB。` }));
      return;
    }

    // Basic mime validation
    if (!file.type.startsWith('audio/')) {
        setState(prev => ({ ...prev, error: `Invalid file type. Please upload an audio file. / 文件格式错误，请上传音频文件。` }));
        return;
    }

    setState({
      status: 'decoding',
      data: null,
      error: null,
      fileName: file.name
    });

    try {
      // 1. DSP Analysis (BPM & Key) - Client Side
      // We pass the file directly to decode and analyze
      const signalStats = await analyzeAudioSignal(file);
      
      // 2. Read File as Base64 for Gemini
      setState(prev => ({ ...prev, status: 'analyzing' }));
      const base64Data = await readFileAsBase64(file);

      // 3. Call AI with signal stats context
      const aiResult = await analyzeAudioContent(base64Data, file.type, signalStats);
      
      // 4. Merge Data
      const finalData: AudioAnalysis = {
        ...signalStats,
        ...aiResult
      };

      setState({
        status: 'success',
        data: finalData,
        error: null,
        fileName: file.name
      });

    } catch (err: any) {
      console.error(err);
      setState(prev => ({
        ...prev,
        status: 'error',
        error: err.message || "An unexpected error occurred. / 发生未知错误。"
      }));
    }
  };

  const readFileAsBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        // Remove Data URL prefix
        const base64 = result.split(',')[1];
        resolve(base64);
      };
      reader.onerror = error => reject(error);
      reader.readAsDataURL(file);
    });
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
        if (fileInputRef.current) {
            fileInputRef.current.files = files;
            const event = new Event('change', { bubbles: true });
            fileInputRef.current.dispatchEvent(event);
        }
    }
  }, []);

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const reset = () => {
    setState({
      status: 'idle',
      data: null,
      error: null,
      fileName: null
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-white selection:bg-cyan-500 selection:text-black font-sans">
      <div className="max-w-6xl mx-auto px-4 py-12 md:py-20">
        
        {/* Header */}
        <header className="text-center mb-16 space-y-6">
            <div className="inline-flex items-center justify-center p-4 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-purple-500/20 border border-white/10 mb-2 shadow-2xl shadow-purple-900/20">
                 <Icons.Wave />
            </div>
            <div>
              <h1 className="text-5xl md:text-6xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white via-neutral-200 to-neutral-400">
                  SonicAnalyze
              </h1>
              <p className="text-lg md:text-xl text-neutral-500 mt-2 font-light">AI Mixing Assistant / 智能混音助手</p>
            </div>
            <p className="text-neutral-400 max-w-lg mx-auto leading-relaxed">
                Accurate BPM & Key Detection + AI Mixing Advice. <br/>
                <span className="text-sm opacity-70">精准 BPM、调式检测 + 智能混音建议。</span>
            </p>
        </header>

        {/* Main Content Area */}
        <main className="transition-all duration-500 min-h-[400px]">
            
            {/* 1. Upload State */}
            {state.status === 'idle' && (
                <div 
                    className="group relative border-2 border-dashed border-neutral-800 hover:border-cyan-500/50 rounded-3xl p-16 text-center transition-all duration-300 cursor-pointer bg-neutral-900/30 hover:bg-neutral-900/80 max-w-2xl mx-auto"
                    onDragOver={handleDragOver}
                    onDrop={handleDrop}
                    onClick={triggerFileInput}
                >
                    <input 
                        type="file" 
                        ref={fileInputRef} 
                        onChange={handleFileUpload} 
                        className="hidden" 
                        accept="audio/*"
                    />
                    <div className="flex flex-col items-center justify-center gap-6">
                        <div className="p-5 rounded-full bg-neutral-800 group-hover:bg-neutral-800/80 group-hover:scale-110 transition-all duration-300 text-cyan-400 shadow-xl">
                            <Icons.Upload />
                        </div>
                        <div className="space-y-2">
                            <h3 className="text-2xl font-medium text-white">Drop audio file / 拖入音频</h3>
                            <p className="text-neutral-500">Supports WAV, MP3, M4A up to {MAX_FILE_SIZE_MB}MB</p>
                        </div>
                    </div>
                </div>
            )}

            {/* 2. Loading / Analyzing State */}
            {(state.status === 'decoding' || state.status === 'analyzing') && (
                <div className="max-w-xl mx-auto space-y-10 animate-in fade-in zoom-in duration-500 pt-10">
                    <div className="text-center space-y-3">
                        <h2 className="text-3xl font-semibold text-white tracking-tight">
                            {state.status === 'decoding' ? 'Processing Signal / 信号处理中...' : 'AI Analyzing / AI 分析中...'}
                        </h2>
                        <p className="text-cyan-400 font-mono text-sm truncate px-4">{state.fileName}</p>
                    </div>
                    
                    <Visualizer />
                    
                    <div className="flex flex-col items-center gap-2 text-xs text-neutral-600 uppercase tracking-widest">
                        <span className="animate-pulse">
                            {state.status === 'decoding' ? 'Calculating BPM & Key...' : 'Generating Mixing Tips...'}
                        </span>
                    </div>
                </div>
            )}

            {/* 3. Error State */}
            {state.status === 'error' && (
                <div className="bg-rose-950/20 border border-rose-500/20 rounded-2xl p-10 text-center max-w-xl mx-auto backdrop-blur-sm">
                    <div className="text-rose-400 mb-6 flex justify-center scale-125"><Icons.Bolt /></div>
                    <h3 className="text-xl font-bold text-rose-200 mb-2">Analysis Failed / 分析失败</h3>
                    <p className="text-rose-200/70 mb-8">{state.error}</p>
                    <button 
                        onClick={reset}
                        className="px-8 py-3 bg-rose-600 hover:bg-rose-500 text-white rounded-full font-medium transition-all shadow-lg shadow-rose-900/20"
                    >
                        Try Again / 重试
                    </button>
                </div>
            )}

            {/* 4. Success Results */}
            {state.status === 'success' && state.data && (
                <div className="space-y-6 animate-in slide-in-from-bottom-8 duration-700 pb-20">
                    
                    {/* Top Stats Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        <ResultCard 
                            labelEn="BPM" 
                            labelZh="速度"
                            value={state.data.bpm} 
                            color="cyan" 
                            icon={<Icons.Bolt />} 
                            delay={0.1}
                        />
                        <ResultCard 
                            labelEn="Key" 
                            labelZh="调式"
                            value={state.data.key} 
                            secondaryValue={state.data.scale} 
                            color="purple" 
                            icon={<Icons.MusicNote />} 
                            delay={0.2}
                        />
                        <ResultCard 
                            labelEn="Genre" 
                            labelZh="风格"
                            value={state.data.genreEn} 
                            secondaryValue={state.data.genreZh}
                            color="rose" 
                            delay={0.3}
                        />
                    </div>

                    {/* Detailed Analysis */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        
                        {/* Instruments & Mood */}
                        <div className="lg:col-span-1 glass-panel rounded-2xl p-8 border border-white/5 space-y-8 h-full">
                            <div>
                                <div className="mb-4">
                                    <h4 className="text-sm font-bold text-neutral-400 uppercase tracking-wider">Instrumentation</h4>
                                    <span className="text-xs text-neutral-600">主要乐器</span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {state.data.instrumentationEn.map((inst, i) => (
                                        <div key={i} className="flex flex-col bg-neutral-800/50 border border-neutral-700/50 rounded-lg px-3 py-1.5">
                                            <span className="text-xs font-medium text-neutral-200">{inst}</span>
                                            {state.data.instrumentationZh[i] && (
                                                <span className="text-[10px] text-neutral-500">{state.data.instrumentationZh[i]}</span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                            
                            <div className="w-full h-px bg-white/5"></div>

                            <div>
                                <div className="mb-4">
                                    <h4 className="text-sm font-bold text-neutral-400 uppercase tracking-wider">Mood</h4>
                                    <span className="text-xs text-neutral-600">情绪氛围</span>
                                </div>
                                <div className="space-y-2">
                                    <p className="text-xl text-white font-light leading-relaxed">
                                        {state.data.moodEn}
                                    </p>
                                    <p className="text-sm text-neutral-400 font-light">
                                        {state.data.moodZh}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Mixing Tips */}
                        <div className="lg:col-span-2 glass-panel rounded-2xl p-8 border border-white/5 relative overflow-hidden h-full flex flex-col">
                             <div className="absolute top-0 right-0 w-80 h-80 bg-cyan-500/5 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
                             
                             <div className="flex items-center gap-3 mb-6">
                                <div className="p-2 bg-cyan-500/10 rounded-lg text-cyan-400">
                                    <Icons.Check />
                                </div>
                                <div>
                                    <h4 className="text-sm font-bold text-cyan-400 uppercase tracking-wider">Mixing Suggestion</h4>
                                    <span className="text-xs text-cyan-500/60">AI 混音建议</span>
                                </div>
                             </div>
                             
                             <div className="space-y-6 flex-grow">
                                <p className="text-lg md:text-xl text-neutral-200 leading-relaxed font-light">
                                    "{state.data.mixingTipsEn}"
                                </p>
                                <div className="pl-4 border-l-2 border-white/10">
                                    <p className="text-base text-neutral-400 leading-relaxed">
                                        {state.data.mixingTipsZh}
                                    </p>
                                </div>
                             </div>
                        </div>
                    </div>

                    <div className="text-center pt-12">
                         <button 
                            onClick={reset}
                            className="text-neutral-500 hover:text-white transition-colors text-sm underline underline-offset-4"
                        >
                            Analyze another track / 分析下一首
                        </button>
                    </div>
                </div>
            )}

        </main>
      </div>
    </div>
  );
};

export default App;