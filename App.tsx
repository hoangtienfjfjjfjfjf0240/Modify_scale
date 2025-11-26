import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Sidebar } from './components/Sidebar';
import { ChatMessage } from './components/ChatMessage';
import { AppMode, Message, Sender, AspectRatio, BatchItem, BatchModel, BatchSubMode, HistoryItem, MockupType } from './types';
import { editImage, searchGrounding, thinkingChat, generatePromptSuggestions, generateBatchVariation, createChatSession } from './services/geminiService';
import { saveHistoryItem, fetchHistory } from './services/supabaseClient';
import { Send, Paperclip, ImagePlus, Loader2, Sparkles, Download, Upload, Layers, X, Zap, LayoutTemplate, Users, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, History, AppWindow, Stamp, Bot, PlayCircle, StopCircle, UserSquare2, BrainCircuit, Wand2 } from 'lucide-react';
import type { Chat } from "@google/genai";

export default function App() {
  const [mode, setMode] = useState<AppMode>(AppMode.BATCH_STUDIO);
  
  // --- CHAT MODE STATE ---
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [chatFile, setChatFile] = useState<File | null>(null); 
  const [chatPreviewUrl, setChatPreviewUrl] = useState<string | null>(null);
  const chatSessionRef = useRef<Chat | null>(null);
  
  // --- BATCH STUDIO STATE ---
  const [batchSettings, setBatchSettings] = useState({
    ratio: '9:16' as AspectRatio,
    count: 4,
    model: 'gemini-3-pro-image-preview' as BatchModel,
    subMode: 'VARIATION' as BatchSubMode,
    mockupType: 'SCREENSHOT' as MockupType
  });

  const [variationFile, setVariationFile] = useState<File | null>(null);
  const [variationPreview, setVariationPreview] = useState<string | null>(null);
  const [faceFile, setFaceFile] = useState<File | null>(null);
  const [facePreview, setFacePreview] = useState<string | null>(null);

  const [variationPrompt, setVariationPrompt] = useState('');
  const [generatedPrompts, setGeneratedPrompts] = useState<BatchItem[]>([]); 
  const [isSuggesting, setIsSuggesting] = useState(false);

  const [mockupSourceFile, setMockupSourceFile] = useState<File | null>(null);
  const [mockupSourcePreview, setMockupSourcePreview] = useState<string | null>(null);
  const [mockupTargetFile, setMockupTargetFile] = useState<File | null>(null);
  const [mockupTargetPreview, setMockupTargetPreview] = useState<string | null>(null);
  const [mockupPrompt, setMockupPrompt] = useState('');
  const [mockupResult, setMockupResult] = useState<BatchItem | null>(null); 

  // --- HISTORY STATE ---
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // --- VIEWER STATE ---
  const [viewingImage, setViewingImage] = useState<{url: string, id?: string} | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);

  // --- CANCELLATION STATE ---
  const abortControllerRef = useRef<AbortController | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null); 
  const faceInputRef = useRef<HTMLInputElement>(null);
  const mockupSourceInputRef = useRef<HTMLInputElement>(null);
  const mockupTargetInputRef = useRef<HTMLInputElement>(null);

  // Scroll chat to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Load History
  useEffect(() => {
    if (batchSettings.subMode === 'HISTORY') {
      setLoadingHistory(true);
      fetchHistory().then(data => {
        setHistoryItems(data);
        setLoadingHistory(false);
      });
    }
  }, [batchSettings.subMode]);

  // Ensure generatedPrompts columns are always visible
  useEffect(() => {
    setGeneratedPrompts(prev => {
        if (prev.length === batchSettings.count) return prev;
        const next = [...prev];
        while (next.length < batchSettings.count) {
            next.push({ id: Math.random().toString(36).substring(7), prompt: '', status: 'pending' });
        }
        if (next.length > batchSettings.count) next.length = batchSettings.count;
        return next;
    });
  }, [batchSettings.count]);

  // Auto-fill Mockup Prompt
  useEffect(() => {
      if (batchSettings.subMode === 'MOCKUP' && !mockupPrompt) {
          if (batchSettings.mockupType === 'SCREENSHOT') {
              setMockupPrompt("Ghép screenshot vào mockup điện thoại cho tôi nhé, chỉ ghép không thêm hiệu ứng gì cả");
          } else {
              setMockupPrompt("Thay thế icon/logo hiện có trong mockup bằng icon tôi tải lên, giữ nguyên phối cảnh");
          }
      }
  }, [batchSettings.subMode, batchSettings.mockupType]);


  // Clear Chat on Mode Change
  useEffect(() => {
    setMessages([]);
    setInput('');
    chatSessionRef.current = null; // Reset chat session
  }, [mode]);

  // Helpers
  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve((reader.result as string).split(',')[1]);
      reader.onerror = reject;
    });
  };

  // --- File Handlers ---
  const handleDrop = useCallback((e: React.DragEvent, target: 'chat' | 'variation' | 'face' | 'mockup-source' | 'mockup-target') => {
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
          const file = e.dataTransfer.files[0];
          if (!file.type.startsWith('image/') && !(target === 'variation' && file.type.startsWith('video/'))) return;
          const reader = new FileReader();
          reader.onloadend = () => {
              const res = reader.result as string;
              if (target === 'chat') { setChatFile(file); setChatPreviewUrl(res); }
              if (target === 'variation') { setVariationFile(file); setVariationPreview(res); }
              if (target === 'face') { setFaceFile(file); setFacePreview(res); }
              if (target === 'mockup-source') { setMockupSourceFile(file); setMockupSourcePreview(res); }
              if (target === 'mockup-target') { setMockupTargetFile(file); setMockupTargetPreview(res); }
          };
          reader.readAsDataURL(file);
      }
  }, []);

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, target: 'chat' | 'variation' | 'face' | 'mockup-source' | 'mockup-target') => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onloadend = () => {
           const res = reader.result as string;
           if (target === 'chat') { setChatFile(file); setChatPreviewUrl(res); }
           if (target === 'variation') { setVariationFile(file); setVariationPreview(res); }
           if (target === 'face') { setFaceFile(file); setFacePreview(res); }
           if (target === 'mockup-source') { setMockupSourceFile(file); setMockupSourcePreview(res); }
           if (target === 'mockup-target') { setMockupTargetFile(file); setMockupTargetPreview(res); }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCancel = () => {
      if (abortControllerRef.current) {
          setIsCancelling(true);
          abortControllerRef.current.abort();
          // Keep the controller ref for a moment so promises can check it, but state update will reset UI
          setTimeout(() => setIsCancelling(false), 500);
      }
  };

  // --- Chat Logic ---
  const handleChatSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if ((!input.trim() && !chatFile) || isLoading) return;

    const currentInput = input;
    const currentFile = chatFile;
    const currentPreview = chatPreviewUrl;
    
    const newMessage: Message = { 
        id: Math.random().toString(36).substring(7), 
        sender: Sender.USER, 
        text: currentInput, 
        imageUrl: currentPreview || undefined, 
        timestamp: Date.now() 
    };
    setMessages(prev => [...prev, newMessage]);

    setIsLoading(true);
    setInput('');
    setChatFile(null);
    setChatPreviewUrl(null);

    try {
      switch (mode) {
        case AppMode.IMAGE_EDIT:
          if (!currentFile || !currentPreview) {
             setMessages(p => [...p, { id: 'err', sender: Sender.AI, text: "Vui lòng tải ảnh lên để chỉnh sửa.", timestamp: Date.now() }]);
             setIsLoading(false); return;
          }
          const base64 = await fileToBase64(currentFile);
          const editResult = await editImage(base64, currentFile.type, currentInput);
          setMessages(p => [...p, { id: 'res', sender: Sender.AI, text: editResult.text, imageUrl: editResult.imageBase64 ? `data:image/png;base64,${editResult.imageBase64}` : undefined, timestamp: Date.now() }]);
          break;
        case AppMode.SEARCH_GROUNDING:
          const searchResult = await searchGrounding(currentInput);
          setMessages(p => [...p, { id: 'res', sender: Sender.AI, text: searchResult.text, groundingChunks: searchResult.groundingChunks, timestamp: Date.now() }]);
          break;
        case AppMode.THINKING:
          const thinkText = await thinkingChat(currentInput);
          setMessages(p => [...p, { id: 'res', sender: Sender.AI, text: thinkText, timestamp: Date.now() }]);
          break;
        case AppMode.CHAT_BOT:
            if (!chatSessionRef.current) {
                chatSessionRef.current = createChatSession();
            }
            const chatRes = await chatSessionRef.current.sendMessage({ message: currentInput });
            setMessages(p => [...p, { id: 'res', sender: Sender.AI, text: chatRes.text, timestamp: Date.now() }]);
            break;
      }
    } catch (error) {
      setMessages(p => [...p, { id: 'err', sender: Sender.AI, text: "Có lỗi xảy ra. " + error, isError: true, timestamp: Date.now() }]);
    } finally {
      setIsLoading(false);
    }
  };

  // --- Batch Logic ---
  const handleSuggestPrompts = async () => {
    if (!variationPrompt.trim() && !variationFile) {
        alert("Vui lòng tải ảnh/video lên hoặc nhập ý tưởng để AI phân tích.");
        return;
    }
    
    if (abortControllerRef.current) abortControllerRef.current.abort();
    abortControllerRef.current = new AbortController();

    setIsSuggesting(true);
    try {
        let mediaB64 = undefined;
        if (variationFile) mediaB64 = await fileToBase64(variationFile);

        const suggestions = await generatePromptSuggestions(
            variationPrompt, 
            batchSettings.count, 
            mediaB64, 
            variationFile?.type,
            abortControllerRef.current.signal
        );
        
        const newItems = suggestions.map((p, idx) => ({
            id: generatedPrompts[idx]?.id || Math.random().toString(36).substring(7),
            prompt: p,
            status: 'pending' as const
        }));
        
        while (newItems.length < batchSettings.count) {
             newItems.push({
                 id: Math.random().toString(36).substring(7),
                 prompt: variationPrompt || `Variation ${newItems.length + 1}`,
                 status: 'pending'
             });
        }

        setGeneratedPrompts(newItems);
    } catch (e: any) {
        if (e.name !== 'AbortError') alert("Lỗi khi phân tích.");
    } finally {
        setIsSuggesting(false);
        if (!abortControllerRef.current?.signal.aborted) {
             abortControllerRef.current = null;
        }
    }
  };

  const handleRunBatch = async () => {
    // Abort any pending requests
    if (abortControllerRef.current) {
        abortControllerRef.current.abort();
    }
    // Create new controller for this batch
    abortControllerRef.current = new AbortController();
    const signal = abortControllerRef.current.signal;

    if (batchSettings.subMode === 'MOCKUP') {
        if (!mockupSourceFile || !mockupTargetFile) {
            alert("Vui lòng tải lên đủ 2 ảnh: Ảnh Nguồn và Mockup Đích");
            return;
        }
        
        const mockId = Math.random().toString(36).substring(7);
        setMockupResult({ id: mockId, prompt: mockupPrompt || "Đang ghép mockup...", status: 'generating' });
        
        try {
            const sourceB64 = await fileToBase64(mockupSourceFile);
            const targetB64 = await fileToBase64(mockupTargetFile);
            
            const res = await generateBatchVariation(
                mockupPrompt, batchSettings.ratio, batchSettings.model, 'MOCKUP',
                sourceB64, mockupSourceFile.type, targetB64, mockupTargetFile.type, batchSettings.mockupType,
                undefined, undefined, // No face ref for mockup
                signal
            );
            
            const fullDataUrl = `data:image/png;base64,${res}`;
            if (!signal.aborted) {
                setMockupResult({ id: mockId, prompt: "Hoàn thành Mockup", status: 'completed', imageUrl: fullDataUrl });
                saveHistoryItem(`Ghép Mockup (${batchSettings.mockupType})`, fullDataUrl, "MOCKUP", batchSettings.ratio);
            }
        } catch (err: any) {
             if (err.name === 'AbortError' || signal.aborted) {
                 setMockupResult({ id: mockId, prompt: "Đã hủy", status: 'error' });
             } else {
                 setMockupResult({ id: mockId, prompt: "Lỗi Mockup", status: 'error' });
             }
        } finally {
            if (!signal.aborted) abortControllerRef.current = null;
        }
        return;
    }

    if (generatedPrompts.length === 0) return;
    
    let refBase64: string | undefined = undefined;
    if (variationFile) refBase64 = await fileToBase64(variationFile);

    let faceBase64: string | undefined = undefined;
    if (faceFile) faceBase64 = await fileToBase64(faceFile);

    setGeneratedPrompts(prev => prev.map(p => ({ ...p, status: 'generating' })));

    const promises = generatedPrompts.map(async (item) => {
        // Check abort before starting individual item
        if (signal.aborted) {
            return { id: item.id, status: 'error', prompt: 'Đã hủy' };
        }
        try {
            const imageBase64 = await generateBatchVariation(
                item.prompt, 
                batchSettings.ratio, 
                batchSettings.model,
                'VARIATION',
                refBase64, 
                variationFile?.type,
                undefined, undefined, undefined,
                faceBase64, faceFile?.type,
                signal
            );
            const fullDataUrl = `data:image/png;base64,${imageBase64}`;
            
            // Only save if not aborted
            if (!signal.aborted) {
                saveHistoryItem(item.prompt, fullDataUrl, "VARIATION", batchSettings.ratio);
            }
            return { id: item.id, status: 'completed', imageUrl: fullDataUrl };
        } catch (err: any) {
            return { id: item.id, status: 'error', prompt: (err.name === 'AbortError' || signal.aborted) ? 'Đã hủy' : item.prompt };
        }
    });

    try {
        const results = await Promise.all(promises);
        
        // Final check before updating state
        if (!signal.aborted) {
            setGeneratedPrompts(prev => prev.map(item => {
                const res = results.find(r => r.id === item.id);
                return res ? { ...item, ...res } as BatchItem : item;
            }));
        } else {
             // If aborted, mark all as cancelled/error to stop spinner
             setGeneratedPrompts(prev => prev.map(item => ({ ...item, status: 'error', prompt: 'Đã hủy' })));
        }
    } finally {
        if (!signal.aborted) abortControllerRef.current = null;
    }
  };

  const handleDownload = (dataUrl: string, filename: string) => {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
  };

  const getViewerList = () => {
      if (batchSettings.subMode === 'HISTORY') return historyItems.map(h => ({ url: h.image_data, id: h.id }));
      if (batchSettings.subMode === 'MOCKUP') return mockupResult?.imageUrl ? [{url: mockupResult.imageUrl, id: mockupResult.id}] : [];
      return generatedPrompts.filter(p => p.imageUrl).map(p => ({ url: p.imageUrl!, id: p.id }));
  }

  const handleNavImage = (dir: 'next' | 'prev', e: React.MouseEvent) => {
      e.stopPropagation();
      if (!viewingImage) return;
      const list = getViewerList();
      const currentIndex = list.findIndex(i => i.id === viewingImage.id);
      if (currentIndex === -1) return;
      
      const nextIndex = dir === 'next' 
        ? (currentIndex + 1) % list.length
        : (currentIndex - 1 + list.length) % list.length;
      setViewingImage(list[nextIndex]);
  };

  const isProcessing = generatedPrompts.some(p => p.status === 'generating') || (mockupResult?.status === 'generating') || isSuggesting;

  const renderBatchStudio = () => (
    <div className="flex flex-col h-full overflow-hidden relative">
        <div className="bg-zinc-950 border-b border-zinc-800 flex justify-center">
            <button 
                onClick={() => setBatchSettings(s => ({...s, subMode: 'VARIATION'}))}
                className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${
                    batchSettings.subMode === 'VARIATION' ? 'border-yellow-500 text-yellow-400' : 'border-transparent text-zinc-500 hover:text-zinc-300'
                }`}
            >
                <Layers size={16} className="inline mr-2" /> Biến thể (Modify)
            </button>
            <button 
                onClick={() => setBatchSettings(s => ({...s, subMode: 'MOCKUP'}))}
                className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${
                    batchSettings.subMode === 'MOCKUP' ? 'border-yellow-500 text-yellow-400' : 'border-transparent text-zinc-500 hover:text-zinc-300'
                }`}
            >
                <LayoutTemplate size={16} className="inline mr-2" /> Ghép Mockup
            </button>
            <button 
                onClick={() => setBatchSettings(s => ({...s, subMode: 'HISTORY'}))}
                className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${
                    batchSettings.subMode === 'HISTORY' ? 'border-yellow-500 text-yellow-400' : 'border-transparent text-zinc-500 hover:text-zinc-300'
                }`}
            >
                <History size={16} className="inline mr-2" /> Lịch sử
            </button>
        </div>

        {batchSettings.subMode !== 'HISTORY' && (
            <div className="bg-zinc-900/80 border-b border-zinc-800 backdrop-blur-xl z-20 p-4 shadow-xl">
                <div className="max-w-full mx-auto flex flex-col gap-4">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                        {batchSettings.subMode === 'VARIATION' && (
                            <>
                                <div 
                                    className="lg:col-span-2 relative h-32 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/50 hover:bg-zinc-800 transition-colors flex flex-col items-center justify-center cursor-pointer overflow-hidden group"
                                    onDrop={(e) => handleDrop(e, 'variation')}
                                    onDragOver={handleDragOver}
                                    onClick={() => fileInputRef.current?.click()}
                                >
                                    <input type="file" ref={fileInputRef} onChange={(e) => handleFileSelect(e, 'variation')} accept="image/*,video/*" className="hidden" />
                                    {variationPreview ? (
                                        <>
                                            {variationFile?.type.startsWith('video/') ? (
                                                <video src={variationPreview} className="absolute inset-0 w-full h-full object-cover opacity-40 group-hover:opacity-20 transition-opacity" autoPlay muted loop />
                                            ) : (
                                                <img src={variationPreview} className="absolute inset-0 w-full h-full object-cover opacity-40 group-hover:opacity-20 transition-opacity" />
                                            )}
                                            
                                            <div className="z-10 flex flex-col items-center text-center">
                                                <span className="text-xs font-bold text-white bg-black/60 px-2 py-1 rounded mb-2">
                                                    {variationFile?.type.startsWith('video/') ? 'Video Hook' : 'Ref Image'}
                                                </span>
                                                {variationFile?.type.startsWith('video/') ? <PlayCircle size={20} className="text-white"/> : <Upload size={20} className="text-white" />}
                                            </div>
                                            <button onClick={(e) => { e.stopPropagation(); setVariationFile(null); setVariationPreview(null); }} className="absolute top-1 right-1 bg-red-500/80 text-white p-1 rounded-full hover:bg-red-500"><X size={12} /></button>
                                        </>
                                    ) : (
                                        <div className="text-center px-2">
                                            <Upload size={20} className="mx-auto text-zinc-500 mb-1" />
                                            <span className="text-[10px] text-zinc-400 font-medium block">Ảnh Gốc/Video</span>
                                        </div>
                                    )}
                                </div>

                                <div 
                                    className="lg:col-span-2 relative h-32 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/50 hover:bg-zinc-800 transition-colors flex flex-col items-center justify-center cursor-pointer overflow-hidden group"
                                    onDrop={(e) => handleDrop(e, 'face')}
                                    onDragOver={handleDragOver}
                                    onClick={() => faceInputRef.current?.click()}
                                >
                                    <input type="file" ref={faceInputRef} onChange={(e) => handleFileSelect(e, 'face')} accept="image/*" className="hidden" />
                                    {facePreview ? (
                                        <>
                                            <img src={facePreview} className="absolute inset-0 w-full h-full object-cover opacity-40 group-hover:opacity-20 transition-opacity" />
                                            <div className="z-10 flex flex-col items-center text-center">
                                                <span className="text-xs font-bold text-white bg-black/60 px-2 py-1 rounded mb-2">Ref Face</span>
                                                <UserSquare2 size={20} className="text-white" />
                                            </div>
                                            <button onClick={(e) => { e.stopPropagation(); setFaceFile(null); setFacePreview(null); }} className="absolute top-1 right-1 bg-red-500/80 text-white p-1 rounded-full hover:bg-red-500"><X size={12} /></button>
                                        </>
                                    ) : (
                                        <div className="text-center px-2">
                                            <UserSquare2 size={20} className="mx-auto text-zinc-500 mb-1" />
                                            <span className="text-[10px] text-zinc-400 font-medium block">Ref Face (Optional)</span>
                                        </div>
                                    )}
                                </div>

                                <div className="lg:col-span-8 relative">
                                    <textarea 
                                        value={variationPrompt}
                                        onChange={(e) => setVariationPrompt(e.target.value)}
                                        placeholder={isSuggesting ? "AI đang phân tích & lên ý tưởng..." : "Nhập ý tưởng biến thể của bạn vào đây (Ví dụ: Biến thành style Cyberpunk, Đổi thành người già, Đổi bối cảnh sang văn phòng...)"}
                                        className="w-full h-32 bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-sm focus:ring-1 focus:ring-yellow-500 resize-none leading-relaxed transition-colors"
                                        style={isSuggesting ? { borderColor: '#eab308', opacity: 0.7 } : {}}
                                    />
                                    {isSuggesting && <div className="absolute top-4 right-4 text-yellow-500 text-xs flex items-center gap-2 bg-zinc-900/80 px-2 py-1 rounded"><Loader2 className="animate-spin" size={14}/> Processing...</div>}
                                    
                                    <div className="absolute bottom-3 right-3 flex gap-2">
                                        {isProcessing && (
                                            <button 
                                                onClick={handleCancel}
                                                className="flex items-center gap-1.5 px-4 py-2 bg-red-500/20 hover:bg-red-500/40 border border-red-500/50 rounded-lg text-xs font-bold text-red-200 transition-colors shadow-lg"
                                            >
                                                <StopCircle size={14} /> Cancel
                                            </button>
                                        )}
                                        <button 
                                            onClick={handleSuggestPrompts}
                                            disabled={isSuggesting}
                                            className="flex items-center gap-1.5 px-4 py-2 bg-purple-600 hover:bg-purple-500 rounded-lg text-xs font-bold text-white transition-colors disabled:opacity-50 shadow-lg shadow-purple-500/20"
                                        >
                                            <Users size={14} />
                                            <span>Generate {batchSettings.count} Variations</span>
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}

                        {batchSettings.subMode === 'MOCKUP' && (
                            <>
                                <div className="lg:col-span-1 flex flex-col gap-2 justify-center">
                                    <button 
                                        onClick={() => setBatchSettings(s => ({...s, mockupType: 'SCREENSHOT'}))}
                                        className={`flex-1 flex flex-col items-center justify-center p-2 rounded-lg border transition-all ${batchSettings.mockupType === 'SCREENSHOT' ? 'bg-yellow-500/10 border-yellow-500 text-yellow-400' : 'bg-zinc-900 border-zinc-800 text-zinc-500'}`}
                                    >
                                        <AppWindow size={18} className="mb-1" /><span className="text-[9px] font-bold">Screen</span>
                                    </button>
                                    <button 
                                        onClick={() => setBatchSettings(s => ({...s, mockupType: 'ICON'}))}
                                        className={`flex-1 flex flex-col items-center justify-center p-2 rounded-lg border transition-all ${batchSettings.mockupType === 'ICON' ? 'bg-yellow-500/10 border-yellow-500 text-yellow-400' : 'bg-zinc-900 border-zinc-800 text-zinc-500'}`}
                                    >
                                        <Stamp size={18} className="mb-1" /><span className="text-[9px] font-bold">Icon/Logo</span>
                                    </button>
                                </div>

                                <div 
                                    className="lg:col-span-2 relative h-32 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/50 flex flex-col items-center justify-center cursor-pointer overflow-hidden"
                                    onDrop={(e) => handleDrop(e, 'mockup-source')}
                                    onDragOver={handleDragOver}
                                    onClick={() => mockupSourceInputRef.current?.click()}
                                >
                                    <input type="file" ref={mockupSourceInputRef} onChange={(e) => handleFileSelect(e, 'mockup-source')} accept="image/*" className="hidden" />
                                    {mockupSourcePreview ? (
                                        <>
                                            <img src={mockupSourcePreview} className="absolute inset-0 w-full h-full object-cover opacity-50" />
                                            <span className="z-10 text-[10px] font-bold text-white bg-black/60 px-2 py-0.5 rounded">{batchSettings.mockupType === 'ICON' ? 'Icon Source' : 'Screenshot'}</span>
                                            <button onClick={(e) => { e.stopPropagation(); setMockupSourceFile(null); setMockupSourcePreview(null); }} className="absolute top-1 right-1 bg-red-500 text-white p-1 rounded-full"><X size={10} /></button>
                                        </>
                                    ) : (
                                        <div className="text-center text-zinc-400"><Upload size={16} className="mx-auto mb-1"/><span className="text-[10px]">Source</span></div>
                                    )}
                                </div>

                                <div 
                                    className="lg:col-span-2 relative h-32 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/50 flex flex-col items-center justify-center cursor-pointer overflow-hidden"
                                    onDrop={(e) => handleDrop(e, 'mockup-target')}
                                    onDragOver={handleDragOver}
                                    onClick={() => mockupTargetInputRef.current?.click()}
                                >
                                    <input type="file" ref={mockupTargetInputRef} onChange={(e) => handleFileSelect(e, 'mockup-target')} accept="image/*" className="hidden" />
                                    {mockupTargetPreview ? (
                                        <>
                                            <img src={mockupTargetPreview} className="absolute inset-0 w-full h-full object-cover opacity-50" />
                                            <span className="z-10 text-[10px] font-bold text-white bg-black/60 px-2 py-0.5 rounded">Target Mockup</span>
                                            <button onClick={(e) => { e.stopPropagation(); setMockupTargetFile(null); setMockupTargetPreview(null); }} className="absolute top-1 right-1 bg-red-500 text-white p-1 rounded-full"><X size={10} /></button>
                                        </>
                                    ) : (
                                        <div className="text-center text-zinc-400"><Upload size={16} className="mx-auto mb-1"/><span className="text-[10px]">Target</span></div>
                                    )}
                                </div>

                                <div className="lg:col-span-7">
                                    <textarea 
                                        value={mockupPrompt}
                                        onChange={(e) => setMockupPrompt(e.target.value)}
                                        placeholder="Mockup prompt (auto-filled)..."
                                        className="w-full h-32 bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-sm focus:ring-1 focus:ring-yellow-500 resize-none leading-relaxed"
                                    />
                                </div>
                            </>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 border-t border-zinc-800/50 pt-3">
                        <div className="flex items-center gap-2 bg-zinc-950 rounded-lg px-3 py-2 border border-zinc-800">
                            <Zap size={14} className="text-zinc-400" />
                            <select 
                                value={batchSettings.model}
                                onChange={(e) => setBatchSettings({...batchSettings, model: e.target.value as BatchModel})}
                                className="bg-transparent text-xs text-zinc-200 focus:ring-0 border-none p-0 cursor-pointer min-w-[120px]"
                            >
                                <option value="gemini-3-pro-image-preview">Pro 3.0 (Beta)</option>
                                <option value="gemini-2.5-flash-image">Flash 2.5</option>
                            </select>
                        </div>
                        
                        <div className="flex items-center gap-2 bg-zinc-950 rounded-lg px-3 py-2 border border-zinc-800">
                            <Layers size={14} className="text-zinc-400" />
                            <select 
                                value={batchSettings.ratio}
                                onChange={(e) => setBatchSettings({...batchSettings, ratio: e.target.value as AspectRatio})}
                                className="bg-transparent text-xs text-zinc-200 focus:ring-0 border-none p-0 cursor-pointer"
                            >
                                <option value="9:16">9:16</option>
                                <option value="16:9">16:9</option>
                                <option value="1:1">1:1</option>
                                <option value="4:3">4:3</option>
                            </select>
                        </div>

                        {batchSettings.subMode === 'VARIATION' && (
                            <div className="flex items-center gap-3 bg-zinc-950 rounded-lg px-3 py-2 border border-zinc-800">
                                <span className="text-xs text-zinc-400">Qty: {batchSettings.count}</span>
                                <input 
                                    type="range" min="1" max="10" 
                                    value={batchSettings.count}
                                    onChange={(e) => setBatchSettings({...batchSettings, count: parseInt(e.target.value)})}
                                    className="w-24 accent-yellow-500 h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer"
                                />
                            </div>
                        )}

                        <div className="flex-1"></div>

                        <button 
                            onClick={isProcessing ? handleCancel : handleRunBatch}
                            className={`px-6 py-2 font-bold rounded-lg transition-all text-sm flex items-center gap-2 shadow-lg ${
                                isProcessing 
                                ? 'bg-red-500 hover:bg-red-400 text-white shadow-red-500/10' 
                                : 'bg-yellow-500 hover:bg-yellow-400 text-zinc-950 shadow-yellow-500/10'
                            }`}
                        >
                            {isProcessing ? <><StopCircle size={16}/> Cancel</> : <><ImagePlus size={16}/> {batchSettings.subMode === 'VARIATION' ? 'Run Batch' : 'Merge Mockup'}</>}
                        </button>
                    </div>
                </div>
            </div>
        )}

        <div className="flex-1 flex flex-col overflow-hidden min-h-0">
             {batchSettings.subMode === 'HISTORY' && (
                <div className="flex-1 bg-zinc-950 overflow-y-auto p-6">
                    {loadingHistory ? <div className="text-center mt-10"><Loader2 className="animate-spin mx-auto"/></div> : (
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                            {historyItems.map(h => (
                                <div key={h.id} onClick={() => setViewingImage({url: h.image_data, id: h.id})} className="cursor-pointer border border-zinc-800 rounded-xl overflow-hidden">
                                    <img src={h.image_data} className="w-full aspect-square object-cover" />
                                </div>
                            ))}
                        </div>
                    )}
                </div>
             )}

             {batchSettings.subMode === 'MOCKUP' && (
                <div className="flex-1 bg-zinc-950 flex items-center justify-center p-6 relative">
                    {mockupResult ? (
                        <div onClick={() => mockupResult.imageUrl && setViewingImage({url: mockupResult.imageUrl, id: mockupResult.id})} className="relative max-h-full aspect-[9/16] bg-zinc-900 rounded-xl overflow-hidden border border-zinc-700 cursor-pointer shadow-2xl">
                            {mockupResult.status === 'generating' ? (
                                <div className="absolute inset-0 flex flex-col items-center justify-center text-yellow-500">
                                    <Loader2 size={48} className="animate-spin mb-4" />
                                    <span>Merging...</span>
                                </div>
                            ) : mockupResult.status === 'error' ? (
                                <div className="flex flex-col items-center text-red-500"><X size={48}/><span>{mockupResult.prompt || "Error"}</span></div>
                            ) : (
                                <img src={mockupResult.imageUrl} className="w-full h-full object-contain" />
                            )}
                        </div>
                    ) : (
                        <div className="text-zinc-600 text-center"><LayoutTemplate size={48} className="mx-auto mb-2 opacity-30"/>Upload and Run</div>
                    )}
                </div>
             )}

             {batchSettings.subMode === 'VARIATION' && (
                <div className="flex-1 bg-zinc-950 overflow-y-auto p-6">
                    <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-4">
                        {generatedPrompts.map((item) => (
                            <div key={item.id} onClick={() => item.imageUrl && setViewingImage({url: item.imageUrl!, id: item.id})} className="aspect-square bg-zinc-900 rounded-xl border border-zinc-800 overflow-hidden relative cursor-pointer group">
                                {item.imageUrl ? <img src={item.imageUrl} className="w-full h-full object-cover" /> : (
                                    <div className="w-full h-full flex flex-col items-center justify-center text-xs text-zinc-500 gap-2 p-2 text-center">
                                        {item.status === 'generating' ? <Loader2 className="animate-spin"/> : item.status === 'error' ? <span className="text-red-500">{item.prompt}</span> : 'Waiting'}
                                    </div>
                                )}
                                {item.imageUrl && <button onClick={(e) => {e.stopPropagation(); handleDownload(item.imageUrl!, 'img.png')}} className="absolute bottom-2 right-2 bg-white text-black p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"><Download size={12}/></button>}
                            </div>
                        ))}
                    </div>
                </div>
             )}

             {batchSettings.subMode === 'VARIATION' && (
                <div className="h-36 bg-zinc-900 border-t border-zinc-800 p-4 overflow-y-auto">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {generatedPrompts.map((item, idx) => (
                            <div key={item.id} className="bg-zinc-950 border border-zinc-800 rounded p-2 flex flex-col h-24">
                                <span className="text-[10px] text-zinc-500 mb-1 flex justify-between">
                                    <span>#{idx+1} {item.status}</span>
                                    {isSuggesting && !item.prompt.includes("AI đang") && <Sparkles size={10} className="text-yellow-500 animate-pulse"/>}
                                </span>
                                <textarea 
                                    value={item.prompt} 
                                    onChange={(e) => setGeneratedPrompts(prev => prev.map(p => p.id === item.id ? {...p, prompt: e.target.value} : p))}
                                    className="flex-1 bg-transparent text-[11px] resize-none border-none p-0 focus:ring-0 text-zinc-300"
                                    placeholder={`Prompt #${idx+1}...`}
                                />
                            </div>
                        ))}
                    </div>
                </div>
             )}
        </div>
    </div>
  );

  const renderChatInterface = () => (
    <>
      <div className="flex-1 overflow-y-auto p-4 md:p-6 scroll-smooth">
        {messages.length === 0 ? (
           <div className="h-full flex flex-col items-center justify-center text-zinc-500 opacity-50">
              <div className="w-16 h-16 bg-zinc-800 rounded-2xl flex items-center justify-center mb-4">
                  {mode === AppMode.THINKING ? <Sparkles size={32} /> : <Bot size={32} />}
              </div>
              <p className="text-sm font-medium">
                  {mode === AppMode.THINKING ? 'Gemini 3.0 Pro Preview' : 'Start a conversation...'}
              </p>
           </div>
        ) : (
           messages.map(msg => <ChatMessage key={msg.id} message={msg} />)
        )}
        {isLoading && (
          <div className="flex justify-start mb-6">
             <div className="bg-zinc-900/50 border border-zinc-800 px-4 py-3 rounded-2xl rounded-tl-none flex items-center space-x-2">
                <Loader2 size={16} className="animate-spin text-yellow-500" />
                <span className="text-zinc-400 text-sm">Thinking...</span>
             </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="p-4 md:p-6 bg-zinc-950 border-t border-zinc-800">
        <div className="max-w-4xl mx-auto relative">
           {chatPreviewUrl && (
             <div className="absolute bottom-full left-0 mb-2 p-2 bg-zinc-900 rounded-xl border border-zinc-800 shadow-xl">
                <img src={chatPreviewUrl} className="h-20 w-auto rounded-lg" />
                <button 
                  onClick={() => { setChatFile(null); setChatPreviewUrl(null); }}
                  className="absolute -top-2 -right-2 bg-zinc-800 text-zinc-400 hover:text-white p-1 rounded-full border border-zinc-700"
                >
                  <X size={12} />
                </button>
             </div>
           )}
           
           <form onSubmit={handleChatSubmit} className="relative flex items-center">
             <button 
               type="button"
               onClick={() => fileInputRef.current?.click()}
               className="absolute left-3 p-2 text-zinc-400 hover:text-zinc-200 transition-colors"
               title="Upload Image"
             >
               <Paperclip size={20} />
             </button>
             <input 
               type="file" 
               ref={fileInputRef}
               onChange={(e) => handleFileSelect(e, 'chat')}
               accept="image/*" 
               className="hidden" 
             />

             <input
               type="text"
               value={input}
               onChange={(e) => setInput(e.target.value)}
               placeholder={mode === AppMode.SEARCH_GROUNDING ? "Ask anything (Google Search enabled)..." : "Type a message..."}
               className="w-full bg-zinc-900 border border-zinc-800 rounded-xl py-3.5 pl-12 pr-12 text-zinc-200 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-yellow-500/50 focus:border-yellow-500/50 transition-all"
             />
             
             <button 
               type="submit"
               disabled={(!input.trim() && !chatFile) || isLoading}
               className="absolute right-2 p-2 bg-yellow-500 text-zinc-950 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-yellow-400 transition-all"
             >
               <Send size={18} />
             </button>
           </form>
           <div className="text-center mt-2">
              <span className="text-[10px] text-zinc-600">
                 {mode === AppMode.THINKING ? 'Gemini 3.0 Pro Preview' : 'Gemini 2.5 Flash'}
              </span>
           </div>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex h-screen bg-zinc-950 text-zinc-100">
      <Sidebar currentMode={mode} setMode={setMode} />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between px-6">
          <h1 className="font-bold text-yellow-500">MODIFY SCALE EDITOR v1.4.2</h1>
          {/* API Key button removed for Vercel deployment */}
        </header>
        <main className="flex-1 flex flex-col min-h-0 relative overflow-hidden">
          {mode === AppMode.BATCH_STUDIO ? renderBatchStudio() : <div className="flex-1 flex flex-col">{renderChatInterface()}</div>}
        </main>
      </div>

      {viewingImage && (
            <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center" onClick={() => setViewingImage(null)}>
                <img src={viewingImage.url} style={{transform: `scale(${zoomLevel})`}} className="max-w-full max-h-full transition-transform" onClick={e => e.stopPropagation()} />
                <div className="absolute bottom-10 flex gap-4 bg-zinc-800/80 p-3 rounded-2xl" onClick={e => e.stopPropagation()}>
                    <button onClick={(e) => handleNavImage('prev', e)}><ChevronLeft /></button>
                    <button onClick={() => setZoomLevel(z => Math.max(0.5, z - 0.25))}><ZoomOut /></button>
                    <button onClick={() => setZoomLevel(z => Math.min(3, z + 0.25))}><ZoomIn /></button>
                    <button onClick={(e) => handleNavImage('next', e)}><ChevronRight /></button>
                    <button onClick={() => handleDownload(viewingImage.url, 'full.png')}><Download /></button>
                </div>
                <button className="absolute top-5 right-5 text-zinc-400 hover:text-white"><X size={32} /></button>
            </div>
      )}
    </div>
  );
}