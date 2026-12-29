/** Languages in the MVP. Add an entry here to offer another one. */
export const LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English', speechTag: 'en-IN' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', speechTag: 'kn-IN' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', speechTag: 'hi-IN' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', speechTag: 'ta-IN' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', speechTag: 'te-IN' },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];
