import { GoogleGenAI, Type, GenerateContentResponse } from "@google/genai";

const getAI = () => {
    // Safety check for browser environments where process might be missing
    let key = '';
    try {
        if (typeof process !== 'undefined' && process.env) {
            key = process.env.API_KEY || '';
        }
    } catch (e) {
        console.warn("Error accessing process.env", e);
    }

    if (!key) {
        // Fallback or explicit error
        // Note: The instruction guarantees process.env.API_KEY is available, 
        // but explicit error helps debugging if environment is misconfigured.
        throw new Error("API Key not found. Please ensure process.env.API_KEY is set.");
    }
    return new GoogleGenAI({ apiKey: key });
};

// Helper to race promise with abort signal
const waitFor = <T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> => {
    if (signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
    return new Promise((resolve, reject) => {
        const abortHandler = () => reject(new DOMException('Aborted', 'AbortError'));
        signal?.addEventListener('abort', abortHandler);
        promise.then(
            res => {
                signal?.removeEventListener('abort', abortHandler);
                resolve(res);
            },
            err => {
                signal?.removeEventListener('abort', abortHandler);
                reject(err);
            }
        );
    });
};

// --- CHAT BOT (Gemini 3.0 Pro) ---
export const createChatSession = () => {
    const ai = getAI();
    return ai.chats.create({
        model: 'gemini-3-pro-preview',
        config: {
            systemInstruction: "You are a helpful and intelligent AI assistant powered by Gemini 3.0 Pro. Provide clear, concise, and helpful answers.",
        }
    });
};

// --- IMAGE EDITING (Gemini 2.5 Flash Image) ---
export const editImage = async (base64Image: string, mimeType: string, prompt: string) => {
    const ai = getAI();
    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash-image',
            contents: {
                parts: [
                    { inlineData: { data: base64Image, mimeType: mimeType } },
                    { text: prompt || "Edit this image" }
                ]
            }
        });

        let resultText = "";
        let resultImageBase64 = undefined;

        if (response.candidates && response.candidates[0].content.parts) {
            for (const part of response.candidates[0].content.parts) {
                if (part.text) {
                    resultText += part.text;
                } else if (part.inlineData) {
                    resultImageBase64 = part.inlineData.data;
                }
            }
        }
        
        return { text: resultText, imageBase64: resultImageBase64 };
    } catch (error) {
        console.error("Edit Image Error:", error);
        throw error;
    }
};

// --- SEARCH GROUNDING (Gemini 2.5 Flash) ---
export const searchGrounding = async (query: string) => {
    const ai = getAI();
    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: query,
            config: {
                tools: [{ googleSearch: {} }]
            }
        });

        return {
            text: response.text,
            groundingChunks: response.candidates?.[0]?.groundingMetadata?.groundingChunks
        };
    } catch (error) {
        console.error("Search Error:", error);
        throw error;
    }
};

// --- THINKING CHAT (Legacy or specialized) ---
export const thinkingChat = async (prompt: string) => {
    const ai = getAI();
    try {
        const response = await ai.models.generateContent({
            model: 'gemini-3-pro-preview',
            contents: prompt,
            config: {
                thinkingConfig: { thinkingBudget: 1024 } // Example budget
            }
        });
        return response.text;
    } catch (error) {
        console.error("Thinking Error:", error);
        throw error;
    }
};

// --- PROMPT SUGGESTIONS (Gemini 2.5 Flash) ---
export const generatePromptSuggestions = async (
    basePrompt: string, 
    count: number, 
    mediaB64?: string, 
    mimeType?: string,
    signal?: AbortSignal
) => {
    const ai = getAI();
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    try {
        const parts: any[] = [];
        if (mediaB64 && mimeType) {
            parts.push({ inlineData: { data: mediaB64, mimeType: mimeType } });
        }
        
        const systemPrompt = `You are a creative director. Generate ${count} distinct and creative variation prompts based on the user's input. 
        If an image is provided, analyze it and suggest variations. 
        Return ONLY a JSON array of strings. Example: ["prompt 1", "prompt 2"].`;

        parts.push({ text: basePrompt ? `Base idea: ${basePrompt}` : "Generate creative variations for this image." });

        const requestPromise = ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: { parts },
            config: {
                systemInstruction: systemPrompt,
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING }
                }
            }
        });

        const response = await waitFor(requestPromise, signal) as GenerateContentResponse;

        const text = response.text;
        if (!text) return [];
        return JSON.parse(text) as string[];
    } catch (error) {
        console.error("Suggestion Error:", error);
        throw error;
    }
};

// --- BATCH GENERATION (Gemini 3.0 Pro Image / 2.5 Flash Image) ---
export const generateBatchVariation = async (
    prompt: string,
    aspectRatio: string,
    model: string,
    mode: 'VARIATION' | 'MOCKUP',
    refImageB64?: string,
    refMimeType?: string,
    targetImageB64?: string,
    targetMimeType?: string,
    mockupType?: string,
    faceImageB64?: string,
    faceMimeType?: string,
    signal?: AbortSignal
) => {
    const ai = getAI();
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    try {
        const parts: any[] = [];
        
        // We will explicitly label images in the text prompt to guide the model.
        let styleRefIndex = 0;
        let faceRefIndex = 0;
        let mockupSourceIndex = 0;
        let mockupTargetIndex = 0;
        let currentIndex = 1;

        // -- VARIATION MODE IMAGES --
        if (mode === 'VARIATION') {
            // Add Style Reference Image
            if (refImageB64 && refMimeType) {
                parts.push({ inlineData: { data: refImageB64, mimeType: refMimeType } });
                styleRefIndex = currentIndex++;
            }
            // Add Face Reference Image
            if (faceImageB64 && faceMimeType) {
                parts.push({ inlineData: { data: faceImageB64, mimeType: faceMimeType } });
                faceRefIndex = currentIndex++;
            }
        } 
        // -- MOCKUP MODE IMAGES --
        else if (mode === 'MOCKUP') {
             // Mockup logic handles image ordering in its own way usually, but let's standardize
             if (refImageB64 && refMimeType) { // Re-purposed 'ref' as source in caller
                 parts.push({ inlineData: { data: refImageB64, mimeType: refMimeType } });
                 mockupSourceIndex = currentIndex++;
             }
             if (targetImageB64 && targetMimeType) {
                 parts.push({ inlineData: { data: targetImageB64, mimeType: targetMimeType } });
                 mockupTargetIndex = currentIndex++;
             }
        }

        let finalPrompt = "";

        if (mode === 'VARIATION') {
            if (faceRefIndex > 0 && styleRefIndex > 0) {
                // Both Style and Face
                finalPrompt = `You have two reference images.
Image ${styleRefIndex}: Reference for composition, style, and clothing.
Image ${faceRefIndex}: Reference for the character's facial identity.

Your Task: Generate a new image based on the prompt: "${prompt}".
CRITICAL INSTRUCTION: You MUST strictly swap/keep the face from Image ${faceRefIndex} onto the character. Use Image ${styleRefIndex} as the base for the pose and surroundings.`;
            } else if (faceRefIndex > 0) {
                // Only Face
                finalPrompt = `You have a reference image (Image ${faceRefIndex}) which determines the character's facial identity.
Your Task: Generate a new image based on the prompt: "${prompt}".
CRITICAL INSTRUCTION: You MUST strictly maintain the facial identity from Image ${faceRefIndex}.`;
            } else if (styleRefIndex > 0) {
                // Only Style/Ref
                finalPrompt = `You have a reference image (Image ${styleRefIndex}).
Your Task: Generate a variation based on the prompt: "${prompt}".
Instruction: Maintain the core elements and composition of Image ${styleRefIndex} while applying the changes described in the prompt.`;
            } else {
                // Text only
                finalPrompt = prompt;
            }
        } else {
            // Mockup Mode (Simpler prompt, relying on model's capability to understand 'mockup' context or prompt instruction)
            finalPrompt = prompt; 
        }
        
        parts.push({ text: finalPrompt });

        const imageConfig: any = {
            aspectRatio: aspectRatio,
        };

        if (model === 'gemini-3-pro-image-preview') {
             imageConfig.imageSize = "1K"; // Defaulting to 1K for speed/quota
        }

        const requestPromise = ai.models.generateContent({
            model: model,
            contents: { parts },
            config: {
                imageConfig
            }
        });

        const response = await waitFor(requestPromise, signal) as GenerateContentResponse;

        let imageBase64 = null;
        if (response.candidates && response.candidates[0].content.parts) {
            for (const part of response.candidates[0].content.parts) {
                if (part.inlineData) {
                    imageBase64 = part.inlineData.data;
                    break;
                }
            }
        }

        if (!imageBase64) throw new Error("No image generated");
        return imageBase64;

    } catch (error) {
        console.error("Batch Gen Error:", error);
        throw error;
    }
};