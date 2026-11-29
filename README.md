# Newborn Rhythm

Baby tracker for feeding, diapers, pumping, schedule + reminders, sourced tips (AAP/CDC), a parent community, and an AI assistant.

- App: Expo (React Native) + Supabase (project `newborn-rhythm`)
- AI: Supabase Edge Function `ask-ai` calling Groq. Set the secret `GROQ_API_KEY` in Supabase (Edge Functions > Secrets). Never put it in the app.
- Bundle ID: `com.figureingitout.newbornrhythm` (do not change; the App Store needs it stable)

## Install with SideStore
1. GitHub > Actions > "Build unsigned iOS IPA" > Run workflow.
2. Download the `NewbornRhythm-ipa` artifact, unzip, open the .ipa in SideStore.
3. Free Apple ID builds expire in 7 days; SideStore refreshes them.

## Later: App Store
Join the Apple Developer Program, add signing via EAS or Xcode, keep the same bundle ID.
