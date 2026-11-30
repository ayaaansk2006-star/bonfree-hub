/* ==========================================================================
   BONFREE-HUB — Public configuration
   --------------------------------------------------------------------------
   ✅ SAFE to put in frontend code:
      - Supabase Project URL
      - Supabase "anon" (public) key — it is designed to be public. Your data
        is protected by Row Level Security (RLS) policies in the database,
        NOT by hiding this key.

   ❌ NEVER put here (or anywhere in /js):
      - The Supabase service_role key
      - Database passwords, SMTP passwords, or any other secret.
      Secrets belong only in Supabase Edge Function environment variables.

   Where to find these values:
      Supabase Dashboard → Project Settings → API
   ========================================================================== */

window.BF_CONFIG = {
  // Live Supabase project (Mumbai, ap-south-1). The anon key is public by design;
  // Row Level Security in the database protects the data.
  SUPABASE_URL: "https://iqqbozjurbgqcitaouyt.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlxcWJvemp1cmJncWNpdGFvdXl0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4ODk4ODAsImV4cCI6MjExMTQ2NTg4MH0.aTBm7KO3B4g42oFYvJgAxHcrAEEqdZHxyo80SWecl8s",

  // Business details shown in the header, footer and contact page.
  // Edit these to match your real store.
  business: {
    name: "BONFREE-HUB",
    tagline: "Modern clothing. Rewarded.",
    email: "hello@bonfree-hub.com",
    phone: "+91 00000 00000",
    address: "Your Store Address, Maharashtra, India",
    hours: "Mon – Sat · 10:00 – 20:00",
    socials: {
      instagram: "https://instagram.com/",
      facebook: "https://facebook.com/",
      tiktok: "https://tiktok.com/",
      whatsapp: "https://wa.me/"
    }
  },

  // Prefix used inside customer QR codes. The scanner (Phase 6) only accepts
  // codes that start with this prefix.
  QR_PREFIX: "BONFREEHUB:MEMBER:"
};
