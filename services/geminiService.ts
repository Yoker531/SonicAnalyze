import { GoogleGenAI, Type } from "@google/genai";
import { AudioAnalysis } from "../types";

// Initialize Gemini Client
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const MODEL_NAME = 'gemini-2.5-flash';

// Define the response schema using strict typing
// NOTE: BPM and Key are removed from here as they are now detected via DSP
const analysisSchema = {
  type: Type.OBJECT,
  properties: {
    genreEn: {
      type: Type.STRING,
      description: "The specific sub-genre of the track in English.",
    },
    genreZh: {
      type: Type.STRING,
      description: "The specific sub-genre of the track in Simplified Chinese.",
    },
    moodEn: {
      type: Type.STRING,
      description: "A 2-3 word description of the emotional vibe in English.",
    },
    moodZh: {
      type: Type.STRING,
      description: "A 2-3 word description of the emotional vibe in Simplified Chinese.",
    },
    instrumentationEn: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "List of dominant instruments detected in English.",
    },
    instrumentationZh: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "List of dominant instruments detected in Simplified Chinese.",
    },
    mixingTipsEn: {
      type: Type.STRING,
      description: "Actionable mixing advice for this specific track style in English.",
    },
    mixingTipsZh: {
      type: Type.STRING,
      description: "Actionable mixing advice for this specific track style in Simplified Chinese.",
    },
  },
  required: [
    "genreEn", "genreZh", 
    "moodEn", "moodZh", 
    "instrumentationEn", "instrumentationZh", 
    "mixingTipsEn", "mixingTipsZh"
  ],
};

// Interface for what the AI returns (subset of AudioAnalysis)
type AIResponse = Omit<AudioAnalysis, 'bpm' | 'key' | 'scale' | 'camelotKey'>;

export const analyzeAudioContent = async (
    base64Audio: string, 
    mimeType: string,
    computedStats: { bpm: number, key: string, scale: string }
): Promise<AIResponse> => {
  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType,
              data: base64Audio,
            },
          },
          {
            text: `You are a professional audio mixing engineer.
            I have performed a signal analysis on this file and detected:
            - BPM: ${computedStats.bpm}
            - Key: ${computedStats.key} ${computedStats.scale}
            
            Based on the audio audio file AND the technical stats provided above:
            1. Identify the specific Genre and Mood.
            2. Detect dominant Instrumentation.
            3. Provide specific, high-level Mixing Advice (EQ, compression, spatial effects) tailored to this specific track and its detected tempo/key.
            
            IMPORTANT: Provide all descriptive text fields (Genre, Mood, Instrumentation, Mixing Tips) in BOTH English and Simplified Chinese.`,
          },
        ],
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: analysisSchema,
        temperature: 0.2, 
      },
    });

    const text = response.text;
    if (!text) {
        throw new Error("No data returned from AI");
    }

    const data = JSON.parse(text) as AIResponse;
    return data;

  } catch (error) {
    console.error("Gemini Analysis Error:", error);
    throw new Error("Failed to analyze audio. The file might be corrupted or too complex.");
  }
};