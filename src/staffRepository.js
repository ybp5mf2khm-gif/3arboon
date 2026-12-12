import { supabase } from './supabaseClient';

export const fetchProviderStaff = (providerId) => supabase
  .from('staff')
  .select('id, project_id, name, specialty, avatar_url, photo_url, work_start, work_end, is_active, created_at')
  .eq('project_id', providerId)
  .order('created_at', { ascending: true });
