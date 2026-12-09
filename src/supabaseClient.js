import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://hqugjgirjgilhnuktuqr.supabase.co/';
const supabaseKey = 'sb_publishable_WhS2LkfbQLZRr8xNQtKuOg__4klxU_T';

export const supabase = createClient(supabaseUrl, supabaseKey);
export const publicSupabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false
  }
});
