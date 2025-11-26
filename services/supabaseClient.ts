import { createClient } from '@supabase/supabase-js';
import { HistoryItem } from '../types';

// Support both standard and Vite/Next.js naming conventions for Vercel
const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const supabase = (supabaseUrl && supabaseKey) 
  ? createClient(supabaseUrl, supabaseKey) 
  : null;

export const saveHistoryItem = async (prompt: string, imageData: string, mode: string, ratio: string) => {
  if (!supabase) {
    console.warn("Supabase not configured. History will not be saved.");
    return null;
  }

  const newItem = {
    prompt,
    image_data: imageData,
    mode,
    ratio,
    // Supabase will handle id (uuid) and created_at (now) if configured in schema, 
    // but we can pass them if the schema expects manual entry. 
    // Assuming standard schema: id (uuid default), created_at (timestamptz default).
    // We pass prompt/image_data/mode/ratio.
  };

  try {
    const { data, error } = await supabase
      .from('history')
      .insert([newItem])
      .select()
      .single();

    if (error) throw error;
    return data as HistoryItem;
  } catch (e) {
    console.error("Failed to save history to Supabase", e);
    return null;
  }
};

export const fetchHistory = async (): Promise<HistoryItem[]> => {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase
      .from('history')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20); // Limit to recent items to manage bandwidth with base64 images

    if (error) throw error;
    return data as HistoryItem[];
  } catch (e) {
    console.error("Failed to fetch history from Supabase", e);
    return [];
  }
};