export interface UserMini {
  id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  verified: boolean;
}

export interface UserPublic extends UserMini {
  bio: string | null;
  cover_url: string | null;
  is_private: boolean;
  followers_count: number;
  following_count: number;
  posts_count: number;
  is_following: boolean;
  is_me: boolean;
  created_at: string | null;
  role?: string;
}

export interface Me extends UserPublic {
  email: string;
  email_verified: boolean;
  is_admin: boolean;
  is_suspended: boolean;
  language: string;
  theme: string;
  show_story_viewers: boolean;
}

export interface Media {
  id: number;
  kind: 'image' | 'video' | 'file';
  url: string;
  mime_type: string;
  width?: number | null;
  height?: number | null;
  duration?: number | null;
  original_name?: string;
  size?: number;
}

export interface Post {
  id: number;
  body: string;
  author: UserMini | null;
  media: Media[];
  visibility: 'public' | 'followers';
  community: { id: number; slug: string; name: string } | null;
  like_count: number;
  comment_count: number;
  share_count: number;
  liked: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface Comment {
  id: number;
  body: string;
  author: UserMini | null;
  parent_id: number | null;
  like_count: number;
  liked: boolean;
  created_at: string | null;
}

export interface Video {
  id: number;
  kind: 'short' | 'long';
  title: string;
  description: string;
  category: string;
  creator: UserMini | null;
  media: Media | null;
  thumbnail: Media | null;
  views: number;
  like_count: number;
  comment_count: number;
  liked: boolean;
  subscribed: boolean;
  created_at: string | null;
}

export interface Story {
  id: number;
  caption: string;
  author: UserMini | null;
  media: Media | null;
  visibility: 'public' | 'followers';
  viewed: boolean;
  viewers_count: number | null;
  created_at: string | null;
  expires_at: string | null;
}

export interface StoryGroup {
  user: UserPublic | null;
  stories: Story[];
  has_unviewed: boolean;
}

export interface Conversation {
  id: number;
  kind: 'direct' | 'group';
  name: string;
  members: UserPublic[];
  member_ids: number[];
  last_message: Message | null;
  unread_count: number;
  updated_at: string | null;
}

export interface Message {
  id: number;
  conversation_id: number;
  body: string;
  sender: UserMini | null;
  sender_id: number;
  media: Media | null;
  created_at: string | null;
  mine: boolean;
}

export interface NotificationItem {
  id: number;
  kind: string;
  body: string;
  is_read: boolean;
  target_type: string | null;
  target_id: number | null;
  actor: UserMini | null;
  created_at: string | null;
}

export interface Community {
  id: number;
  slug: string;
  name: string;
  description: string;
  rules?: string;
  avatar_url: string | null;
  cover_url?: string | null;
  is_private: boolean;
  member_count: number;
  joined: boolean;
  role: string | null;
  creator: UserPublic | null;
  created_at?: string | null;
  is_hidden?: boolean;
}

export interface Paginated<T> {
  items: T[];
  next_cursor?: number | null;
  has_more?: boolean;
}

export interface ExploreData {
  popular_posts: Post[];
  trending_hashtags: { tag: string; count: number }[];
  communities: Community[];
  creators: UserPublic[];
}

export interface SearchResults {
  query: string;
  type: string;
  users?: UserPublic[];
  posts?: Post[];
  posts_next_cursor?: number | null;
  hashtags?: { tag: string; count: number }[];
  communities?: Community[];
  videos?: Video[];
  videos_next_cursor?: number | null;
}

export interface AdminStats {
  users: number;
  active_users: number;
  posts: number;
  videos: number;
  comments: number;
  communities: number;
  stories: number;
  open_reports: number;
  new_users_7d: number;
  generated_at: string;
}

export interface ReportItem {
  id: number;
  target_type: string;
  target_id: number;
  reason: string;
  details: string;
  status: string;
  created_at: string;
}

export interface AuditItem {
  id: number;
  actor_id: number | null;
  action: string;
  target_type: string;
  target_id: number | null;
  details: string;
  created_at: string;
}

export interface LoginHistoryItem {
  id: number;
  ip: string;
  user_agent: string;
  success: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  token_type?: string;
  expires_in?: number;
  user: UserMini;
}

export interface WSEvent {
  type: 'message.new' | 'typing' | 'notification' | 'message.read' | 'conversation.new' | 'community.role';
  conversation_id?: number;
  data?: Record<string, unknown> & {
    id?: number;
    user_id?: number;
    typing?: boolean;
    role?: string;
    read_at?: string;
    body?: string;
  };
}
