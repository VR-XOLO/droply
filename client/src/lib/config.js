const DEFAULT_STUN = 'stun:stun.l.google.com:19302,stun:stun.cloudflare.com:3478';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export const ICE_SERVERS = [
  { urls: (import.meta.env.VITE_STUN_URLS || DEFAULT_STUN).split(',').map((url) => url.trim()) },
];
