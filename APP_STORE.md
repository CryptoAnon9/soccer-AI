# Getting Pitchside into the App Store

Everything Apple checks for is built. This is the order to do the rest. Steps marked **(you)** need your accounts or decisions.

## What's already built for App Review
| Apple requirement | Where it lives |
|---|---|
| 1.2 Filter objectionable content before posting | AI check of caption + 4 video frames (`src/lib/moderation.ts`). Clips can **only** be created by the server after this check. Banned-word filter on every text field (`blocked_terms` in the DB) |
| 1.2 Report offensive content | ⋯ menu on every clip, comment, player card and team listing |
| 1.2 Timely response | `/admin` queue sorts oldest first and flags anything near 24h. Admins get a push notification on every report. 3 reports auto-hides a clip |
| 1.2 Block abusive users | Block on clips, comments, players, coaches and inside every chat. Hides content both ways. Managed in Settings |
| 1.2 Published contact info | Settings → Contact & safety, plus the `/support` page |
| Zero-tolerance terms (EULA) | Must accept at signup (`terms_accepted_at`) |
| 5.1.1(v) Delete account in-app | Settings → Delete account (files + data) |
| Privacy policy URL | `/privacy` |
| Kids' data | Under-13s can't self-register; first name + last initial only; no ads/tracking |
| 4.2 Minimum functionality | Native app: camera recording, swipe video feed, push notifications |
| Permission prompts | Camera, microphone and photo-library messages in `mobile/app.json` |
| Privacy manifest | `ios.privacyManifests` in `mobile/app.json` |

## Step by step

### 1. Backend (about 30 min)
1. Supabase: create the project and run `supabase/migrations/0001_init.sql`, then `0002_app_store_safety.sql`, then `0003_grants.sql`, then `0004_match_usage.sql`, then `0005_email_and_club_requests.sql`, then `0006_clip_edits.sql`, `0007_activity_and_quiet_hours.sql`, `0008_profiles_clubs_events.sql`, `0009_clip_previews.sql`, `0010_messages.sql`, `0011_lock_role.sql`, `0012_recruiting.sql`, `0013_coach_to_teen_parent.sql`, `0014_saved_searches.sql`, `0015_message_emails.sql`, `0016_card_views.sql`, `0017_saved_clips.sql`, `0018_quick_start_clips.sql`, `0019_team_rosters.sql`, `0020_web_push_and_clip_alerts.sql`, `0021_highlight_reels.sql`, in the SQL editor.
2. Database → Extensions: make sure **pg_net** is enabled (it sends push notifications).
3. Upgrade to **Pro ($25/mo)** before real users arrive. Free projects pause after a week of inactivity, and Apple's reviewer can't test a paused backend.
4. Deploy the website on Vercel with the env vars in `.env.example`. **The app needs the live site**: it hosts the terms/privacy pages, AI moderation, AI Match, and account deletion.
5. Sign up on the site, then in Supabase set your profile's `is_admin = true`.

### 2. Accounts **(you)**
- **Apple Developer Program**: $99/yr. Enroll as an organization (your LLC) so the store shows the company name. You'll need a free D-U-N-S number, which can take 1–2 weeks, so start now.
- **Expo account** (free) at expo.dev.
- **Google Play Console**: $25 one-time, if you want Android too.
- A **support email** on your domain, set as `NEXT_PUBLIC_SUPPORT_EMAIL` / `EXPO_PUBLIC_SUPPORT_EMAIL`.
- Your **company legal name** in `NEXT_PUBLIC_COMPANY_NAME`. Have a lawyer review `/privacy` and `/terms`.

### 3. Configure the app
In `mobile/`:
```bash
cp .env.example .env          # Supabase URL/anon key + your Vercel URL
npm install
npx eas-cli@latest login
npx eas-cli@latest init       # fills in extra.eas.projectId (needed for push)
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_URL --value https://... --environment production
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value ... --environment production
npx eas-cli@latest env:create --name EXPO_PUBLIC_API_URL --value https://your-app.vercel.app --environment production
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPPORT_EMAIL --value support@yourdomain.com --environment production
```
If `com.pitchside.app` is taken, or you rename the app, change `ios.bundleIdentifier` / `android.package` in `app.json`.

### 4. Test on your phone (TestFlight)
```bash
npx eas-cli@latest build --platform ios --profile production   # builds in the cloud; no Mac needed
npx eas-cli@latest submit --platform ios                        # uploads to App Store Connect / TestFlight
```
Install through TestFlight. Test the full flow: sign up as a parent, add a player, record and post a clip, report and block from a second account, test interest → invite as a coach, and delete the account.

### 5. App Store Connect listing **(you)**
- **Category:** Sports. **Do not** select the Kids category.
- **Age rating questionnaire:** answer *Yes* to "User-Generated Content" and to messaging/social features. Expect a **13+** rating (parents run younger kids' accounts).
- **Privacy "nutrition label":** Data Linked to You → Contact Info (email, name), User Content (photos/videos, other content), Location (coarse: town), Identifiers (user ID). All for App Functionality. **No tracking.**
- **Privacy Policy URL:** `https://your-domain/privacy`. **Support URL:** `https://your-domain/support`.
- **Screenshots:** 6.9" iPhone (at least 3). Take them from TestFlight with real-looking demo content.
- **Review notes and demo account:** create a parent account with a player and 2–3 clean clips, plus a coach account with a team and an opening. Paste both logins and this note:
  > Pitchside is a youth soccer highlight and team-finder app. Parents manage accounts for players under 13. Moderation: every clip is AI-screened before posting; users can report and block from the ⋯ menu on any clip, comment, player or team; reports are reviewed within 24 hours (admin queue at /admin); users accept zero-tolerance Terms at signup; account deletion is in Settings.

### 6. Submit
Submit for review. First reviews usually take 1–3 days. If it's rejected, paste the rejection message to Claude and we'll fix it and resubmit.

## Ongoing obligations
- **Check `/admin` every day.** Apple's guideline is "timely," and reviewers have required action within 24 hours.
- Verify coaches only after seeing club affiliation and a current SafeSport certificate.
- Add words to `blocked_terms` as you see new problems (`insert into blocked_terms values ('word');`).
