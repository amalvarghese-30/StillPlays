import type {
  NotificationLanguagePref,
  NotificationRenderedLanguage,
  NotificationTemplateDef,
} from './notification.types.js';

export const NOTIFICATION_TEMPLATES: NotificationTemplateDef[] = [
  {
    id: 'rec_taste_match',
    category: 'recommendation',
    title: {
      en: 'Made for your ears: {{track}}',
      hinglish: 'Bore ho rahe ho? {{artist}} ka mast gaana lagayein? 🎧',
    },
    body: {
      en: '{{artist}} — matches what you have been vibing to lately.',
      hinglish: '"{{track}}" suno — mood turant fresh ho jayega!',
    },
    actions: [
      { type: 'PLAY_NOW', labelEn: 'Play Now', labelHinglish: 'Play Now' },
      { type: 'ADD_TO_QUEUE', labelEn: 'Add to Queue', labelHinglish: 'Queue Mein Daalo' },
    ],
    priority: 2,
    cooldownHours: 12,
    maxPerDay: 2,
    maxPerWeek: 6,
    expiryHours: 48,
  },
  {
    id: 'artist_release_new',
    category: 'new_artist_release',
    title: {
      en: '{{artist}} has something new for you',
      hinglish: 'Chai thandi ho jayegi, par {{artist}} ki vibe garam hai ☕',
    },
    body: {
      en: 'Listen to "{{track}}" — a fresh pick from an artist you love.',
      hinglish: 'Tumhare favourite {{artist}} ka "{{track}}" ready hai — play karein?',
    },
    actions: [
      { type: 'LISTEN_NOW', labelEn: 'Listen Now', labelHinglish: 'Suno Abhi' },
      { type: 'VIEW_ARTIST', labelEn: 'View Artist', labelHinglish: 'Artist Dekho' },
    ],
    priority: 1,
    cooldownHours: 16,
    maxPerDay: 1,
    maxPerWeek: 5,
    expiryHours: 72,
  },
  {
    id: 'mood_morning',
    category: 'mood',
    moodPeriod: 'morning',
    title: {
      en: 'Good morning! Start with a fresh beat',
      hinglish: 'Subah ki shuruaat + {{artist}} = pure sukoon ☀️',
    },
    body: {
      en: 'Kick off your morning with "{{track}}" by {{artist}}.',
      hinglish: 'Uth gaye? "{{track}}" lagao aur din mast shuru karo!',
    },
    actions: [
      { type: 'PLAY_NOW', labelEn: 'Play Now', labelHinglish: 'Play Now' },
    ],
    priority: 3,
    cooldownHours: 18,
    maxPerDay: 1,
    maxPerWeek: 5,
    expiryHours: 24,
  },
  {
    id: 'mood_evening',
    category: 'mood',
    moodPeriod: 'evening',
    title: {
      en: 'Your evening soundtrack is ready',
      hinglish: 'Traffic ya work stress? {{track}} suno, dil khush! 🌆',
    },
    body: {
      en: 'Unwind with "{{track}}" by {{artist}}.',
      hinglish: 'Shaam ho gayi boss — {{artist}} ke saath thoda chill ho jaaye?',
    },
    actions: [
      { type: 'PLAY_NOW', labelEn: 'Play Now', labelHinglish: 'Play Now' },
    ],
    priority: 3,
    cooldownHours: 18,
    maxPerDay: 1,
    maxPerWeek: 5,
    expiryHours: 24,
  },
  {
    id: 'mood_night',
    category: 'mood',
    moodPeriod: 'night',
    title: {
      en: 'One more song before you call it a night?',
      hinglish: 'Raat ke vibes + {{artist}} — neend se pehle ek last gaana? 🌙',
    },
    body: {
      en: 'Soft late-night pick: "{{track}}" by {{artist}}.',
      hinglish: 'Sone se pehle ek sukoon bhara track: "{{track}}".',
    },
    actions: [
      { type: 'PLAY_NOW', labelEn: 'Play Now', labelHinglish: 'Play Now' },
    ],
    priority: 3,
    cooldownHours: 18,
    maxPerDay: 1,
    maxPerWeek: 5,
    expiryHours: 18,
  },
  {
    id: 'mood_focus',
    category: 'mood',
    moodPeriod: 'focus',
    title: {
      en: 'Need some focus? Your mix is ready',
      hinglish: 'Kaam karte karte thak gaye? Break banta hai boss! 🎧',
    },
    body: {
      en: 'Stay in the zone with "{{track}}" by {{artist}}.',
      hinglish: 'Focus mode mein "{{track}}" by {{artist}} chalayein?',
    },
    actions: [
      { type: 'PLAY_NOW', labelEn: 'Play Now', labelHinglish: 'Play Now' },
    ],
    priority: 3,
    cooldownHours: 18,
    maxPerDay: 1,
    maxPerWeek: 5,
    expiryHours: 24,
  },
  {
    id: 'playlist_reminder_fav',
    category: 'playlist_reminder',
    title: {
      en: 'Your playlist "{{playlist}}" is waiting',
      hinglish: 'Tumhari "{{playlist}}" playlist tumhe miss kar rahi hai! 💜',
    },
    body: {
      en: 'It has been a while — jump back into your favourite tracks.',
      hinglish: 'Itna sannata kyun hai? Aaj phir se "{{playlist}}" bajate hain!',
    },
    actions: [
      { type: 'PLAY_PLAYLIST', labelEn: 'Play Playlist', labelHinglish: 'Play Playlist' },
      { type: 'SHUFFLE', labelEn: 'Shuffle', labelHinglish: 'Shuffle' },
    ],
    priority: 4,
    cooldownHours: 36,
    maxPerDay: 1,
    maxPerWeek: 3,
    expiryHours: 72,
  },
  {
    id: 'continuation_resume',
    category: 'continuation',
    title: {
      en: 'Pick up where you left off',
      hinglish: 'Gaana beech mein chhod diya? Wahi se continue karein? 😉',
    },
    body: {
      en: '"{{track}}" by {{artist}} is ready to resume whenever you want.',
      hinglish: '"{{track}}" abhi bhi wait kar raha hai — sunna resume karo!',
    },
    actions: [
      { type: 'CONTINUE_LISTENING', labelEn: 'Continue Listening', labelHinglish: 'Continue Suno' },
    ],
    priority: 2,
    cooldownHours: 18,
    maxPerDay: 1,
    maxPerWeek: 4,
    expiryHours: 48,
  },
  {
    id: 'discovery_genre',
    category: 'discovery',
    title: {
      en: 'Something worth discovering for your taste',
      hinglish: 'StillWorks Play pe ek naya gem mila hai! ✨',
    },
    body: {
      en: 'Try "{{track}}" by {{artist}} — fresh discovery picked for you.',
      hinglish: 'Tumhare vibe se match karta track: "{{track}}" by {{artist}}.',
    },
    actions: [
      { type: 'PLAY_NOW', labelEn: 'Play Now', labelHinglish: 'Play Now' },
    ],
    priority: 5,
    cooldownHours: 36,
    maxPerDay: 1,
    maxPerWeek: 3,
    expiryHours: 72,
  },
  {
    id: 'trending_now',
    category: 'trending',
    title: {
      en: "This week's trending track is here",
      hinglish: 'Sab log yehi bajaa rahe hain — tumne suna kya? 🔥',
    },
    body: {
      en: '"{{track}}" by {{artist}} is making waves right now.',
      hinglish: 'Aaj ka sabse trending track: "{{track}}" by {{artist}}!',
    },
    actions: [
      { type: 'PLAY_NOW', labelEn: 'Play Now', labelHinglish: 'Play Now' },
    ],
    priority: 6,
    cooldownHours: 24,
    maxPerDay: 1,
    maxPerWeek: 4,
    expiryHours: 48,
  },
  {
    id: 're_engagement_warm',
    category: 're_engagement',
    title: {
      en: 'We found fresh music for your space',
      hinglish: 'Kaafi time ho gaya! Bina music ke din adhura hai na? 🎶',
    },
    body: {
      en: 'Whenever you are ready, "{{track}}" by {{artist}} is waiting.',
      hinglish: 'Chalo mood lift karte hain — "{{track}}" by {{artist}} ready hai!',
    },
    actions: [
      { type: 'PLAY_NOW', labelEn: 'Play Now', labelHinglish: 'Play Now' },
    ],
    priority: 7,
    cooldownHours: 48,
    maxPerDay: 1,
    maxPerWeek: 2,
    expiryHours: 96,
  },
];

export function resolveRenderedLanguage(
  pref: NotificationLanguagePref,
  category: string
): NotificationRenderedLanguage {
  if (pref === 'en') return 'en';
  if (pref === 'hinglish') return 'hinglish';
  // Smart Mix defaults to lively Hinglish for engagement & discovery, crisp English for transactional
  if (category === 'transactional') return 'en';
  return 'hinglish';
}

export function renderTemplateText(
  templateStr: string,
  vars: Record<string, string | undefined>
): string {
  return templateStr.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    const val = vars[key];
    return val && val.trim() ? val.trim() : '';
  });
}

export function getTemplateById(id: string): NotificationTemplateDef | undefined {
  return NOTIFICATION_TEMPLATES.find((t) => t.id === id);
}
