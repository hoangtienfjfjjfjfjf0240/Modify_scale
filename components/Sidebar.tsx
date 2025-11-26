import React from 'react';
import { Layers, Wand2, Search, BrainCircuit, Bot } from 'lucide-react';
import { AppMode } from '../types';

interface SidebarProps {
  currentMode: AppMode;
  setMode: (mode: AppMode) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ currentMode, setMode }) => {
  const menuItems = [
    {
      id: AppMode.BATCH_STUDIO,
      icon: Layers,
      label: 'Modify Scale Editor',
      desc: 'Tạo & Sửa ảnh hàng loạt'
    },
    {
      id: AppMode.IMAGE_EDIT,
      icon: Wand2,
      label: 'Chỉnh Sửa Magic',
      desc: 'Sửa ảnh bằng Chat'
    },
    {
      id: AppMode.SEARCH_GROUNDING,
      icon: Search,
      label: 'Tìm kiếm & Chat',
      desc: 'Thông tin thực tế'
    },
    {
      id: AppMode.THINKING,
      icon: BrainCircuit,
      label: 'Suy Luận Sâu',
      desc: 'Gemini 3.0 Tư duy'
    },
    {
      id: AppMode.CHAT_BOT,
      icon: Bot,
      label: 'AI Chat Bot',
      desc: 'Trò chuyện thông minh'
    }
  ];

  return (
    <div className="w-64 bg-zinc-950 border-r border-zinc-800 flex flex-col h-full shrink-0">
      <div className="p-6 flex items-center gap-3">
        <div className="w-8 h-8 bg-yellow-500 rounded-lg flex items-center justify-center font-bold text-zinc-950 text-xl">M</div>
        <span className="font-bold text-lg text-white">Modify Scale</span>
      </div>

      <nav className="flex-1 px-3 space-y-2 overflow-y-auto">
        {menuItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setMode(item.id)}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all group ${
              currentMode === item.id 
                ? 'bg-zinc-900 border border-yellow-500/30 text-yellow-500 shadow-lg shadow-yellow-500/5' 
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200 hover:border-zinc-800 border border-transparent'
            }`}
          >
            <item.icon size={20} className={currentMode === item.id ? 'text-yellow-500' : 'text-zinc-500 group-hover:text-zinc-300'} />
            <div>
              <div className={`font-medium text-sm ${currentMode === item.id ? 'text-yellow-500' : 'text-zinc-300'}`}>
                {item.label}
              </div>
              <div className="text-[10px] text-zinc-600 font-medium mt-0.5">
                {item.desc}
              </div>
            </div>
          </button>
        ))}
      </nav>
      
      <div className="p-4 border-t border-zinc-800 text-center">
        <span className="text-[10px] text-zinc-600">Powered by Gemini API</span>
      </div>
    </div>
  );
};