export interface ReportIn {
  target_type: 'post' | 'video' | 'comment' | 'user' | 'message' | 'community' | 'story';
  target_id: number;
  reason: string;
  details: string;
}
