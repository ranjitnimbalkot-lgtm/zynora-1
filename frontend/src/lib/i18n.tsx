import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Language = 'en' | 'hi' | 'hinglish';

const en: Record<string, string> = {
  appName: 'Zynora', tagline: 'Your orbit, your people',
  home: 'Home', explore: 'Explore', search: 'Search', stories: 'Stories', reels: 'Reels',
  videos: 'Videos', communities: 'Communities', chat: 'Chat', notifications: 'Notifications',
  profile: 'Profile', settings: 'Settings', admin: 'Admin', logout: 'Log out', login: 'Sign in',
  register: 'Create account', language: 'Language', theme: 'Theme', dark: 'Dark', light: 'Light',
  loading: 'Loading…', retry: 'Retry', save: 'Save', saving: 'Saving…', cancel: 'Cancel',
  delete: 'Delete', edit: 'Edit', submit: 'Submit', send: 'Send', sending: 'Sending…', close: 'Close',
  more: 'More', share: 'Share', report: 'Report', follow: 'Follow', following: 'Following',
  unfollow: 'Unfollow', block: 'Block', unblock: 'Unblock', mute: 'Mute', unmute: 'Unmute',
  subscribe: 'Subscribe', unsubscribe: 'Unsubscribe', subscribed: 'Subscribed',
  like: 'Like', unlike: 'Unlike', comment: 'Comment', comments: 'Comments', reply: 'Reply',
  replies: 'Replies', post: 'Post', posts: 'Posts', shorts: 'Shorts', upload: 'Upload',
  create: 'Create', join: 'Join', joined: 'Joined', leave: 'Leave', members: 'Members',
  rules: 'Rules', viewAll: 'View all', noResults: 'Nothing here yet', errorTitle: 'Something went wrong',
  confirm: 'Confirm', back: 'Back', next: 'Next', searchPlaceholder: 'Search Zynora…',
  all: 'All', forYou: 'For you', users: 'People', hashtags: 'Hashtags',
  replyingTo: 'Replying to {name}',
  visibility: 'Visibility', public: 'Public', followers: 'Followers only', private: 'Private',
  views: 'views', likes: 'likes', shares: 'shares', story: 'Story', storiesTitle: 'Stories',
  addStory: 'Add to story', viewStory: 'View story', viewers: 'Viewers', caption: 'Caption',
  myStories: 'My stories',
  duration: 'Duration', hours: 'Hours', deleteStory: 'Delete story',
  writeSomething: 'Write something…', createPost: 'Create post', attachMedia: 'Attach photos or videos',
  noPosts: 'No posts yet. Be the first to share something!', editPost: 'Edit post',
  deletePost: 'Delete post', deleteConfirm: 'Are you sure you want to delete this?',
  copyLink: 'Copy link', linkCopied: 'Link copied to clipboard',
  email: 'Email', username: 'Username', password: 'Password', displayName: 'Display name',
  newPassword: 'New password', confirmPassword: 'Confirm password', bio: 'Bio',
  forgotPassword: 'Forgot password?', verifyEmail: 'Verify email', verificationToken: 'Verification token',
  resetToken: 'Reset token', noAccount: "Don't have an account?", haveAccount: 'Already have an account?',
  welcome: 'Welcome to Zynora', welcomeSub: 'A space that moves with you.',
  signInSub: 'Sign in to your orbit', registerSub: 'Start your journey on Zynora',
  verified: 'Verified', followersCount: 'followers', followingCount: 'following',
  postsCount: 'posts', editProfile: 'Edit profile', coverPhoto: 'Cover photo', avatar: 'Avatar',
  uploadAvatar: 'Change avatar', uploadCover: 'Change cover',
  storyViewers: 'Story viewers', showStoryViewers: 'Show story viewers',
  privacy: 'Privacy', preferences: 'Preferences', dataExport: 'Export my data', deactivate: 'Deactivate account',
  deleteAccount: 'Delete account', loginHistory: 'Login history', blockedUsers: 'Blocked users',
  exportDownload: 'Download JSON', deactivateConfirm: 'Deactivate your account? You can sign in again to reactivate.',
  deleteAccountConfirm: 'This permanently removes your personal identifiers. Enter your password to continue.',
  reason: 'Reason', details: 'Details', reportSubmitted: 'Report submitted for review',
  spam: 'Spam', harassment: 'Harassment', hate: 'Hate speech', other: 'Other',
  conversations: 'Conversations', newChat: 'New message', groupChat: 'New group',
  participants: 'Participants', groupName: 'Group name', typeMessage: 'Type a message…',
  typing: 'is typing…', noConversations: 'No conversations yet. Start one!',
  noMessages: 'No messages yet. Say hello!', leaveGroup: 'Leave group',
  addMember: 'Add member', removeMember: 'Remove member', makeModerator: 'Make moderator',
  markAllRead: 'Mark all as read', prefs: 'Notification preferences', unread: 'unread',
  noNotifications: 'You are all caught up', markRead: 'Mark as read',
  popularPosts: 'Popular now', creators: 'Creators to follow', trends: 'Trending hashtags',
  discover: 'Discover what is happening', categories: 'Categories', general: 'General',
  uploadVideo: 'Upload video', title: 'Title', description: 'Description',
  watchVideo: 'Watch video', noVideos: 'No videos yet',
  moderation: 'Moderation', auditLogs: 'Audit logs', stats: 'Overview',
  suspend: 'Suspend', restore: 'Restore', makeAdmin: 'Make admin', removeAdmin: 'Remove admin',
  hide: 'Hide', unhide: 'Unhide', review: 'Review', resolve: 'Resolve', dismiss: 'Dismiss',
  reports: 'Reports', openReports: 'Open reports', usersCount: 'Users',
  activeUsers: 'Active users', newUsers: 'New this week',
  createCommunity: 'Create community', communityName: 'Community name',
  communityDesc: 'Description', communityRules: 'Rules (one per line)',
  about: 'About', noCommunities: 'No communities found',
  communityPrivate: 'Private community', postToCommunity: 'Post to community',
  emptySearch: 'Type something to start searching',
  offline: 'You are offline. Some features are unavailable.',
  connectionLost: 'Reconnecting…', connected: 'Connected',
  retryQuestion: 'Please try again',
};

const hi: Record<string, string> = {
  appName: 'ज़िनोरा', tagline: 'आपकी ऑर्बिट, आपके लोग',
  home: 'होम', explore: 'एक्सप्लोर', search: 'खोजें', stories: 'स्टोरीज़', reels: 'रील्स',
  videos: 'वीडियो', communities: 'कम्युनिटीज़', chat: 'चैट', notifications: 'सूचनाएँ',
  profile: 'प्रोफ़ाइल', settings: 'सेटिंग्स', admin: 'एडमिन', logout: 'लॉग आउट', login: 'साइन इन',
  register: 'खाता बनाएँ', language: 'भाषा', theme: 'थीम', dark: 'डार्क', light: 'लाइट',
  loading: 'लोड हो रहा है…', retry: 'फिर से कोशिश करें', save: 'सहेजें', saving: 'सहेजा जा रहा है…', cancel: 'रद्द करें',
  delete: 'हटाएँ', edit: 'संपादित करें', submit: 'जमा करें', send: 'भेजें', sending: 'भेजा जा रहा है…', close: 'बंद करें',
  more: 'और', share: 'शेयर', report: 'रिपोर्ट', follow: 'फ़ॉलो', following: 'फ़ॉलो कर रहे हैं',
  unfollow: 'अनफ़ॉलो', block: 'ब्लॉक', unblock: 'अनब्लॉक', mute: 'म्यूट', unmute: 'अनम्यूट',
  subscribe: 'सब्सक्राइब', unsubscribe: 'अनसब्सक्राइब', subscribed: 'सब्सक्राइब किया',
  like: 'लाइक', unlike: 'अनलाइक', comment: 'कमेंट', comments: 'कमेंट्स', reply: 'जवाब',
  replies: 'जवाब', post: 'पोस्ट', posts: 'पोस्ट्स', shorts: 'शॉर्ट्स', upload: 'अपलोड',
  create: 'बनाएँ', join: 'जॉइन', joined: 'जॉइन किया', leave: 'छोड़ें', members: 'सदस्य',
  rules: 'नियम', viewAll: 'सभी देखें', noResults: 'अभी यहाँ कुछ नहीं है', errorTitle: 'कुछ गलत हो गया',
  confirm: 'पुष्टि करें', back: 'वापस', next: 'आगे', searchPlaceholder: 'ज़िनोरा में खोजें…',
  all: 'सभी', forYou: 'आपके लिए', users: 'लोग', hashtags: 'हैशटैग',
  replyingTo: '{name} को जवाब दे रहे हैं',
  visibility: 'दृश्यता', public: 'सार्वजनिक', followers: 'केवल फ़ॉलोअर्स', private: 'निजी',
  views: 'व्यूज़', likes: 'लाइक्स', shares: 'शेयर', story: 'स्टोरी', storiesTitle: 'स्टोरीज़',
  addStory: 'स्टोरी जोड़ें', viewStory: 'स्टोरी देखें', viewers: 'दर्शक', caption: 'कैप्शन',
  myStories: 'मेरी स्टोरीज़',
  duration: 'अवधि', hours: 'घंटे', deleteStory: 'स्टोरी हटाएँ',
  writeSomething: 'कुछ लिखें…', createPost: 'पोस्ट बनाएँ', attachMedia: 'फ़ोटो या वीडियो जोड़ें',
  noPosts: 'अभी कोई पोस्ट नहीं है। पहले बने आप!', editPost: 'पोस्ट संपादित करें',
  deletePost: 'पोस्ट हटाएँ', deleteConfirm: 'क्या आप वाकई इसे हटाना चाहते हैं?',
  copyLink: 'लिंक कॉपी करें', linkCopied: 'लिंक क्लिपबोर्ड पर कॉपी हुआ',
  email: 'ईमेल', username: 'यूज़रनेम', password: 'पासवर्ड', displayName: 'प्रदर्शित नाम',
  newPassword: 'नया पासवर्ड', confirmPassword: 'पासवर्ड की पुष्टि करें', bio: 'बायो',
  forgotPassword: 'पासवर्ड भूल गए?', verifyEmail: 'ईमेल सत्यापित करें', verificationToken: 'सत्यापन टोकन',
  resetToken: 'रीसेट टोकन', noAccount: 'खाता नहीं है?', haveAccount: 'पहले से खाता है?',
  welcome: 'ज़िनोरा में आपका स्वागत है', welcomeSub: 'एक जगह जो आपके साथ चले।',
  signInSub: 'अपनी ऑर्बिट में साइन इन करें', registerSub: 'ज़िनोरा पर अपनी यात्रा शुरू करें',
  verified: 'सत्यापित', followersCount: 'फ़ॉलोअर्स', followingCount: 'फ़ॉलो कर रहे हैं',
  postsCount: 'पोस्ट्स', editProfile: 'प्रोफ़ाइल संपादित करें', coverPhoto: 'कवर फ़ोटो', avatar: 'अवतार',
  uploadAvatar: 'अवतार बदलें', uploadCover: 'कवर बदलें',
  storyViewers: 'स्टोरी दर्शक', showStoryViewers: 'स्टोरी दर्शक दिखाएँ',
  privacy: 'गोपनीयता', preferences: 'पसंद', dataExport: 'मेरा डेटा निर्यात करें', deactivate: 'खाता निष्क्रिय करें',
  deleteAccount: 'खाता हटाएँ', loginHistory: 'लॉगिन इतिहास', blockedUsers: 'ब्लॉक किए गए लोग',
  exportDownload: 'JSON डाउनलोड करें', deactivateConfirm: 'अपना खाता निष्क्रिय करें? दोबारा लॉगिन पर सक्रिय हो जाएगा।',
  deleteAccountConfirm: 'यह आपकी व्यक्तिगत पहचान हमेशा के लिए हटा देगा। जारी रखने के लिए पासवर्ड दर्ज करें।',
  reason: 'कारण', details: 'विवरण', reportSubmitted: 'रिपोर्ट समीक्षा के लिए भेजी गई',
  spam: 'स्पैम', harassment: 'उत्पीड़न', hate: 'घृणा भाषण', other: 'अन्य',
  conversations: 'बातचीत', newChat: 'नई चैट', groupChat: 'नया ग्रुप',
  participants: 'प्रतिभागी', groupName: 'ग्रुप का नाम', typeMessage: 'संदेश लिखें…',
  typing: 'टाइप कर रहे हैं…', noConversations: 'अभी कोई बातचीत नहीं है। शुरू करें!',
  noMessages: 'अभी कोई संदेश नहीं है। नमस्ते कहें!', leaveGroup: 'ग्रुप छोड़ें',
  addMember: 'सदस्य जोड़ें', removeMember: 'सदस्य हटाएँ', makeModerator: 'मॉडरेटर बनाएँ',
  markAllRead: 'सभी पढ़ा हुआ करें', prefs: 'सूचना प्राथमिकताएँ', unread: 'अपठित',
  noNotifications: 'आप सब जान चुके हैं', markRead: 'पढ़ा हुआ करें',
  popularPosts: 'अभी लोकप्रिय', creators: 'फ़ॉलो करने के लिए क्रिएटर्स', trends: 'ट्रेंडिंग हैशटैग',
  discover: 'जानें कि क्या हो रहा है', categories: 'श्रेणियाँ', general: 'सामान्य',
  uploadVideo: 'वीडियो अपलोड करें', title: 'शीर्षक', description: 'विवरण',
  watchVideo: 'वीडियो देखें', noVideos: 'अभी कोई वीडियो नहीं है',
  moderation: 'मॉडरेशन', auditLogs: 'ऑडिट लॉग', stats: 'सारांश',
  suspend: 'निलंबित करें', restore: 'बहाल करें', makeAdmin: 'एडमिन बनाएँ', removeAdmin: 'एडमिन हटाएँ',
  hide: 'छिपाएँ', unhide: 'दिखाएँ', review: 'समीक्षा', resolve: 'हल करें', dismiss: 'खारिज करें',
  reports: 'रिपोर्ट्स', openReports: 'खुली रिपोर्ट्स', usersCount: 'उपयोगकर्ता',
  activeUsers: 'सक्रिय उपयोगकर्ता', newUsers: 'इस सप्ताह नए',
  createCommunity: 'कम्युनिटी बनाएँ', communityName: 'कम्युनिटी का नाम',
  communityDesc: 'विवरण', communityRules: 'नियम (एक पंक्ति में एक)',
  about: 'परिचय', noCommunities: 'कोई कम्युनिटी नहीं मिली',
  communityPrivate: 'निजी कम्युनिटी', postToCommunity: 'कम्युनिटी में पोस्ट करें',
  emptySearch: 'खोज शुरू करने के लिए कुछ टाइप करें',
  offline: 'आप ऑफ़लाइन हैं। कुछ सुविधाएँ उपलब्ध नहीं हैं।',
  connectionLost: 'फिर से कनेक्ट हो रहा है…', connected: 'कनेक्टेड',
  retryQuestion: 'कृपया फिर से कोशिश करें',
};

const hinglish: Record<string, string> = {
  appName: 'Zynora', tagline: 'Tera orbit, tere log',
  home: 'Home', explore: 'Explore', search: 'Search', stories: 'Stories', reels: 'Reels',
  videos: 'Videos', communities: 'Communities', chat: 'Chat', notifications: 'Notifications',
  profile: 'Profile', settings: 'Settings', admin: 'Admin', logout: 'Log out', login: 'Sign in',
  register: 'Account banao', language: 'Language', theme: 'Theme', dark: 'Dark', light: 'Light',
  loading: 'Load ho raha hai…', retry: 'Dobara try karo', save: 'Save', saving: 'Save ho raha hai…', cancel: 'Cancel',
  delete: 'Delete', edit: 'Edit', submit: 'Submit', send: 'Bhejo', sending: 'Bheja ja raha hai…', close: 'Band karo',
  more: 'Aur', share: 'Share', report: 'Report', follow: 'Follow', following: 'Following',
  unfollow: 'Unfollow', block: 'Block', unblock: 'Unblock', mute: 'Mute', unmute: 'Unmute',
  subscribe: 'Subscribe', unsubscribe: 'Unsubscribe', subscribed: 'Subscribed',
  like: 'Like', unlike: 'Unlike', comment: 'Comment', comments: 'Comments', reply: 'Reply',
  replies: 'Replies', post: 'Post', posts: 'Posts', shorts: 'Shorts', upload: 'Upload',
  create: 'Banao', join: 'Join', joined: 'Join kiya', leave: 'Chhodo', members: 'Members',
  rules: 'Rules', viewAll: 'Sab dekho', noResults: 'Abhi yahan kuch nahi hai', errorTitle: 'Kuch gadbad ho gayi',
  confirm: 'Confirm', back: 'Wapas', next: 'Aage', searchPlaceholder: 'Zynora mein search karo…',
  all: 'Sab', forYou: 'Tere liye', users: 'Logo', hashtags: 'Hashtags',
  replyingTo: '{name} ko reply kar rahe ho',
  visibility: 'Visibility', public: 'Public', followers: 'Sirf followers', private: 'Private',
  views: 'views', likes: 'likes', shares: 'shares', story: 'Story', storiesTitle: 'Stories',
  addStory: 'Story daalo', viewStory: 'Story dekho', viewers: 'Viewers', caption: 'Caption',
  myStories: 'Meri stories',
  duration: 'Duration', hours: 'Ghante', deleteStory: 'Story delete karo',
  writeSomething: 'Kuch likho…', createPost: 'Post banao', attachMedia: 'Photos ya videos attach karo',
  noPosts: 'Abhi koi post nahi hai. Pehle bano!', editPost: 'Post edit karo',
  deletePost: 'Post delete karo', deleteConfirm: 'Kya tum ise delete karna chahte ho?',
  copyLink: 'Link copy karo', linkCopied: 'Link clipboard me copy ho gaya',
  email: 'Email', username: 'Username', password: 'Password', displayName: 'Display name',
  newPassword: 'Naya password', confirmPassword: 'Password confirm karo', bio: 'Bio',
  forgotPassword: 'Password bhool gaye?', verifyEmail: 'Email verify karo', verificationToken: 'Verification token',
  resetToken: 'Reset token', noAccount: 'Account nahi hai?', haveAccount: 'Pehle se account hai?',
  welcome: 'Zynora me welcome', welcomeSub: 'Ek jagah jo tere saath chale.',
  signInSub: 'Apne orbit me sign in karo', registerSub: 'Zynora par apna safar shuru karo',
  verified: 'Verified', followersCount: 'followers', followingCount: 'following',
  postsCount: 'posts', editProfile: 'Profile edit karo', coverPhoto: 'Cover photo', avatar: 'Avatar',
  uploadAvatar: 'Avatar badlo', uploadCover: 'Cover badlo',
  storyViewers: 'Story viewers', showStoryViewers: 'Story viewers dikhao',
  privacy: 'Privacy', preferences: 'Preferences', dataExport: 'Mera data export karo', deactivate: 'Account deactivate karo',
  deleteAccount: 'Account delete karo', loginHistory: 'Login history', blockedUsers: 'Block kiye log',
  exportDownload: 'JSON download karo', deactivateConfirm: 'Account deactivate karna hai? Login karke wapas active kar sakte ho.',
  deleteAccountConfirm: 'Isse teri personal details hamesha ke liye hat jayengi. Continue ke liye password daalo.',
  reason: 'Reason', details: 'Details', reportSubmitted: 'Report review ke liye bhej diya',
  spam: 'Spam', harassment: 'Harassment', hate: 'Hate speech', other: 'Other',
  conversations: 'Conversations', newChat: 'Nayi chat', groupChat: 'Naya group',
  participants: 'Participants', groupName: 'Group ka naam', typeMessage: 'Message likho…',
  typing: 'typing kar rahe hain…', noConversations: 'Abhi koi chat nahi hai. Ek shuru karo!',
  noMessages: 'Abhi koi message nahi hai. Hello bolo!', leaveGroup: 'Group chhodo',
  addMember: 'Member add karo', removeMember: 'Member hatao', makeModerator: 'Moderator banao',
  markAllRead: 'Sab read karo', prefs: 'Notification preferences', unread: 'unread',
  noNotifications: 'Tum sab pakke ho', markRead: 'Read karo',
  popularPosts: 'Abhi popular', creators: 'Follow karne ke creators', trends: 'Trending hashtags',
  discover: 'Dekho kya ho raha hai', categories: 'Categories', general: 'General',
  uploadVideo: 'Video upload karo', title: 'Title', description: 'Description',
  watchVideo: 'Video dekho', noVideos: 'Abhi koi video nahi hai',
  moderation: 'Moderation', auditLogs: 'Audit logs', stats: 'Overview',
  suspend: 'Suspend karo', restore: 'Restore karo', makeAdmin: 'Admin banao', removeAdmin: 'Admin hatao',
  hide: 'Hide karo', unhide: 'Dikhao', review: 'Review', resolve: 'Resolve', dismiss: 'Dismiss',
  reports: 'Reports', openReports: 'Open reports', usersCount: 'Users',
  activeUsers: 'Active users', newUsers: 'Is week naye',
  createCommunity: 'Community banao', communityName: 'Community ka naam',
  communityDesc: 'Description', communityRules: 'Rules (ek line me ek)',
  about: 'About', noCommunities: 'Koi community nahi mili',
  communityPrivate: 'Private community', postToCommunity: 'Community me post karo',
  emptySearch: 'Search shuru karne ke liye kuch likho',
  offline: 'Tum offline ho. Kuch features unavailable hain.',
  connectionLost: 'Reconnect ho raha hai…', connected: 'Connected',
  retryQuestion: 'Dobara try karo',
};

const dictionaries: Record<Language, Record<string, string>> = { en, hi, hinglish };
export const languageOptions: { value: Language; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'हिन्दी' },
  { value: 'hinglish', label: 'Hinglish' },
];

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  setLang: () => undefined,
  t: (key) => key,
});

function initialLanguage(): Language {
  const saved = localStorage.getItem('zynora_language');
  return saved === 'hi' || saved === 'hinglish' || saved === 'en' ? saved : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(initialLanguage);

  useEffect(() => {
    localStorage.setItem('zynora_language', lang);
    document.documentElement.lang = lang === 'hinglish' ? 'en' : lang;
  }, [lang]);

  const setLang = useCallback((value: Language) => setLangState(value), []);
  const t = useCallback((key: string, vars?: Record<string, string | number>) => {
    let value = dictionaries[lang][key] ?? dictionaries.en[key] ?? key;
    if (vars) {
      for (const [name, replacement] of Object.entries(vars)) {
        value = value.split(`{${name}}`).join(String(replacement));
      }
    }
    return value;
  }, [lang]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
