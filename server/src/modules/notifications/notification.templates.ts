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
      hinglish: 'Tumhare taste ka ek naya track mila hai!',
    },
    body: {
      en: '{{artist}} — matches what you have been vibing to lately.',
      hinglish: '{{track}} by {{artist}} — yeh gaana tumhari playlist mein hona chahiye.',
    },
    actions: [
      { type: 'PLAY_NOW', labelEn: 'Play Now', labelHinglish: 'Play Now' },
      { type: 'ADD_TO_QUEUE', labelEn: 'Add to Queue', labelHinglish: 'Queue Mein Daalo' },
      { type: 'NOT_INTERESTED', labelEn: 'Not Interested', labelHinglish: 'Not Interested' },
    ],
    priority: 3,
    cooldownHours: 24,
    maxPerDay: 1,
    maxPerWeek: 5,
    expiryHours: 72,
  },
  {
    id: 'artist_release_new',
    category: 'new_artist_release',
    title: {
      en: '{{artist}} has something new for you',
      hinglish: '{{artist}} ka naya gaana aa gaya!',
    },
    body: {
      en: 'Listen to "{{track}}" — a fresh pick from an artist you love.',
      hinglish: 'Tumhare favourite artist ka latest track "{{track}}" sunoge?',
    },
    actions: [
      { type: 'LISTEN_NOW', labelEn: 'Listen Now', labelHinglish: 'Suno Abhi' },
      { type: 'VIEW_ARTIST', labelEn: 'View Artist', labelHinglish: 'Artist Dekho' },
      { type: 'SAVE_SONG', labelEn: 'Save Song', labelHinglish: 'Save Karo' },
    ],
    priority: 2,
    cooldownHours: 24,
    maxPerDay: 1,
    maxPerWeek: 4,
    expiryHours: 96,
  },
  {
    id: 'mood_morning',
    category: 'mood',
    moodPeriod: 'morning',
    title: {
      en: 'Good morning! Start with a fresh beat',
      hinglish: 'Subah ki shuruaat ek fresh playlist ke saath?',
    },
    body: {
      en: 'Kick off your morning with "{{track}}" by {{artist}}.',
      hinglish: 'Morning vibe ke liye "{{track}}" by {{artist}} ready hai.',
    },
    actions: [
      { type: 'PLAY_NOW', labelEn: 'Play Now', labelHinglish: 'Play Now' },
      { type: 'ADD_TO_QUEUE', labelEn: 'Add to Queue', labelHinglish: 'Add to Queue' },
    ],
    priority: 4,
    cooldownHours: 18,
    maxPerDay: 1,
    maxPerWeek: 4,
    expiryHours: 24,
  },
  {
    id: 'mood_evening',
    category: 'mood',
    moodPeriod: 'evening',
    title: {
      en: 'Your evening soundtrack is ready',
      hinglish: 'Shaam ho gayi, ab thoda music ho jaaye?',
    },
    body: {
      en: 'Unwind with "{{track}}" by {{artist}}.',
      hinglish: 'Evening chill ke liye "{{track}}" by {{artist}} suno.',
    },
    actions: [
      { type: 'PLAY_NOW', labelEn: 'Play Now', labelHinglish: 'Play Now' },
      { type: 'SAVE_SONG', labelEn: 'Save Song', labelHinglish: 'Save Karo' },
    ],
    priority: 4,
    cooldownHours: 18,
    maxPerDay: 1,
    maxPerWeek: 4,
    expiryHours: 24,
  },
  {
    id: 'mood_night',
    category: 'mood',
    moodPeriod: 'night',
    title: {
      en: 'One more song before you call it a night?',
      hinglish: 'Late night vibes ke liye kuch special?',
    },
    body: {
      en: 'Soft late-night pick: "{{track}}" by {{artist}}.',
      hinglish: 'Sone se pehle ek sukoon bhara track: "{{track}}" by {{artist}}.',
    },
    actions: [
      { type: 'PLAY_NOW', labelEn: 'Play Now', labelHinglish: 'Play Now' },
      { type: 'DISMISS', labelEn: 'Not Now', labelHinglish: 'Abhi Nahi' },
    ],
    priority: 4,
    cooldownHours: 18,
    maxPerDay: 1,
    maxPerWeek: 4,
    expiryHours: 18,
  },
  {
    id: 'mood_focus',
    category: 'mood',
    moodPeriod: 'focus',
    title: {
      en: 'Need some focus? Your mix is ready',
      hinglish: 'Kaam ke saath thoda peaceful music?',
    },
    body: {
      en: 'Stay in the zone with "{{track}}" by {{artist}}.',
      hinglish: 'Focus mode ke liye "{{track}}" by {{artist}} try karo.',
    },
    actions: [
      { type: 'PLAY_NOW', labelEn: 'Play Now', labelHinglish: 'Play Now' },
      { type: 'ADD_TO_QUEUE', labelEn: 'Add to Queue', labelHinglish: 'Queue Mein Daalo' },
    ],
    priority: 4,
    cooldownHours: 18,
    maxPerDay: 1,
    maxPerWeek: 4,
    expiryHours: 24,
  },
  {
    id: 'playlist_reminder_fav',
    category: 'playlist_reminder',
    title: {
      en: 'Your playlist "{{playlist}}" is waiting',
      hinglish: 'Tumhari "{{playlist}}" playlist wait kar rahi hai!',
    },
    body: {
      en: 'It has been a while — jump back into your favourite tracks.',
      hinglish: 'Woh wali playlist yaad hai? Aaj phir se sunte hain?',
    },
    actions: [
      { type: 'PLAY_PLAYLIST', labelEn: 'Play Playlist', labelHinglish: 'Play Playlist' },
      { type: 'SHUFFLE', labelEn: 'Shuffle', labelHinglish: 'Shuffle' },
      { type: 'OPEN_LIBRARY', labelEn: 'Open Library', labelHinglish: 'Library' },
    ],
    priority: 5,
    cooldownHours: 48,
    maxPerDay: 1,
    maxPerWeek: 3,
    expiryHours: 72,
  },
  {
    id: 'continuation_resume',
    category: 'continuation',
    title: {
      en: 'Pick up where you left off',
      hinglish: 'Jahan chhoda tha, wahi se continue karein?',
    },
    body: {
      en: '"{{track}}" by {{artist}} is ready to resume whenever you want.',
      hinglish: 'Last time wala track "{{track}}" resume karne ke liye ready hai.',
    },
    actions: [
      { type: 'CONTINUE_LISTENING', labelEn: 'Continue Listening', labelHinglish: 'Continue Suno' },
      { type: 'OPEN_QUEUE', labelEn: 'Open Queue', labelHinglish: 'Queue Dekho' },
      { type: 'DISMISS', labelEn: 'Dismiss', labelHinglish: 'Dismiss' },
    ],
    priority: 3,
    cooldownHours: 24,
    maxPerDay: 1,
    maxPerWeek: 4,
    expiryHours: 48,
  },
  {
    id: 'discovery_genre',
    category: 'discovery',
    title: {
      en: 'Something worth discovering for your taste',
      hinglish: 'Tumhare taste se match karta ek naya track mila!',
    },
    body: {
      en: 'Try "{{track}}" by {{artist}} — fresh discovery picked for you.',
      hinglish: 'Naya vibe try karo: "{{track}}" by {{artist}}.',
    },
    actions: [
      { type: 'PLAY_NOW', labelEn: 'Play Now', labelHinglish: 'Play Now' },
      { type: 'VIEW_ARTIST', labelEn: 'View Artist', labelHinglish: 'Artist Dekho' },
      { type: 'NOT_INTERESTED', labelEn: 'Not Interested', labelHinglish: 'Not Interested' },
    ],
    priority: 6,
    cooldownHours: 48,
    maxPerDay: 1,
    maxPerWeek: 2,
    expiryHours: 96,
  },
  {
    id: 'trending_now',
    category: 'trending',
    title: {
      en: "This week's trending track is here",
      hinglish: 'Aaj ka trending music check kiya?',
    },
    body: {
      en: '"{{track}}" by {{artist}} is making waves right now.',
      hinglish: 'Abhi sab log "{{track}}" by {{artist}} sun rahe hain!',
    },
    actions: [
      { type: 'PLAY_NOW', labelEn: 'Play Now', labelHinglish: 'Play Now' },
      { type: 'ADD_TO_QUEUE', labelEn: 'Add to Queue', labelHinglish: 'Queue Mein Daalo' },
    ],
    priority: 7,
    cooldownHours: 36,
    maxPerDay: 1,
    maxPerWeek: 3,
    expiryHours: 48,
  },
  {
    id: 're_engagement_warm',
    category: 're_engagement',
    title: {
      en: 'We found fresh music for your space',
      hinglish: 'Kaafi time ho gaya! Kuch naya sunna hai?',
    },
    body: {
      en: 'Whenever you are ready, "{{track}}" by {{artist}} is waiting.',
      hinglish: 'Music break khatam karein? "{{track}}" by {{artist}} ready hai.',
    },
    actions: [
      { type: 'PLAY_NOW', labelEn: 'Play Now', labelHinglish: 'Play Now' },
      { type: 'DISMISS', labelEn: 'Not Now', labelHinglish: 'Abhi Nahi' },
    ],
    priority: 8,
    cooldownHours: 72,
    maxPerDay: 1,
    maxPerWeek: 1,
    expiryHours: 120,
  },
];

export function resolveRenderedLanguage(
  pref: NotificationLanguagePref,
  category: string
): NotificationRenderedLanguage {
  if (pref === 'en') return 'en';
  if (pref === 'hinglish') return 'hinglish';
  // Smart Mix: transactional stays crisp English; conversational discovery/moods use Hinglish when appropriate
  if (category === 'transactional') return 'en';
  if (category === 'mood' || category === 'playlist_reminder' || category === 're_engagement') {
    return 'hinglish';
  }
  return 'en';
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
