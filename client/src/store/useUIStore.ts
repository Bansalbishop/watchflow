import { create } from 'zustand';
import { TmdbVideo } from '@/lib/types';

interface TrailerState {
  open: boolean;
  title: string;
  youtubeKey: string | null;
  videos: TmdbVideo[];
}

interface UIState {
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  surpriseOpen: boolean;
  setSurpriseOpen: (open: boolean) => void;
  trailer: TrailerState;
  openTrailer: (title: string, youtubeKey: string, videos?: TmdbVideo[]) => void;
  setTrailerKey: (youtubeKey: string) => void;
  closeTrailer: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  mobileMenuOpen: false,
  setMobileMenuOpen: (open) => set({ mobileMenuOpen: open }),
  surpriseOpen: false,
  setSurpriseOpen: (open) => set({ surpriseOpen: open }),
  trailer: { open: false, title: '', youtubeKey: null, videos: [] },
  openTrailer: (title, youtubeKey, videos = []) =>
    set({ trailer: { open: true, title, youtubeKey, videos } }),
  setTrailerKey: (youtubeKey) =>
    set((s) => ({ trailer: { ...s.trailer, youtubeKey } })),
  closeTrailer: () => set({ trailer: { open: false, title: '', youtubeKey: null, videos: [] } }),
}));
