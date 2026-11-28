import { createClient } from '@supabase/supabase-js';

// The anon key is a publishable key — safe to ship in the (public) bundle. It grants
// nothing on its own: frame_* tables have RLS on with no anon policies, and the
// Edge Function requires a valid authenticated session. The frame logs in once and
// the session persists in the WebView's localStorage, auto-refreshing across reboots.
export const supabase = createClient(
	import.meta.env.VITE_SUPABASE_URL,
	import.meta.env.VITE_SUPABASE_ANON_KEY,
	{
		auth: {
			persistSession: true,
			autoRefreshToken: true,
			detectSessionInUrl: false
		}
	}
);
