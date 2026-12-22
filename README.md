# Wazza ⚽

A social app for youth soccer. Players post highlight clips. Coaches and clubs post teams, open roster spots, tryouts and guest-player needs. AI helps families find teams that fit.

**Stack:** Next.js 16 website + API · Expo (React Native) iPhone/Android app in `mobile/` · Supabase (Postgres, Auth, Storage) · Claude API for matching and moderation

📱 **Shipping to the App Store?** See [APP_STORE.md](APP_STORE.md).

## Features (v0.1)
- **Clip feed**: vertical video feed with likes, comments and reports
- **Player cards**: birth year, age group, level, positions, bio, "looking for a team" flag, followers
- **Clip privacy**: clips are public by default. Any clip can be set to private, which means only the owner plus coaches of teams the player has sent interest to can see it.
- **Team finder**: filter open spots by birth year, boys/girls, level, town and type (roster / tryout / guest)
- **Interest flow**: a family taps "I'm interested", and the coach replies with Invite or Decline plus a note
- **AI Match**: family describes needs (drive time, budget, nights, playing time vs. competition). Claude searches the web for real clubs and tryouts near their town, ranks them together with spots posted on Wazza, and explains each fit. Only links that actually came back from search are shown. Capped at `MATCH_DAILY_LIMIT` runs per account per day (default 10)
- **Coach dashboard**: teams, openings, incoming interest

## Kid-safety rules (enforced in the database, not just the UI)
| Rule | How |
|---|---|
| Under-13s can't self-register | Players must confirm 13+; otherwise a parent account owns the player card (COPPA) |
| Minimal personal info | Public name is first name + last initial. No DOB, school, or address stored |
| No DMs | Coaches only communicate through interest replies, which go to the account owner (the parent) |
| Moderation | Any signed-in user can report a clip or comment. 3 reports auto-hides it; only admins can unhide |
| Comments | Owners can turn comments off per player and delete any comment on their clips |
| Video access | Videos live in a private bucket and are served through 1-hour signed URLs, issued only after the visibility check passes |
| Coach trust | Verified badge set by admin only (club affiliation + SafeSport) |

`supabase/tests/rls_test.sql` exercises these rules against a local Postgres.

## Setup
1. Create a project at [supabase.com](https://supabase.com).
2. In the SQL editor, run `supabase/migrations/0001_init.sql`, then `0002_app_store_safety.sql`, then `0003_grants.sql`, then `0004_match_usage.sql`, then `0005_email_and_club_requests.sql`, then `0006_clip_edits.sql`, `0007_activity_and_quiet_hours.sql`, `0008_profiles_clubs_events.sql`, `0009_clip_previews.sql`, `0010_messages.sql`, `0011_lock_role.sql`, `0012_recruiting.sql`, `0013_coach_to_teen_parent.sql`, `0014_saved_searches.sql`, `0015_message_emails.sql`, `0016_card_views.sql`, `0017_saved_clips.sql`, `0018_quick_start_clips.sql`, `0019_team_rosters.sql`, `0020_web_push_and_clip_alerts.sql`, `0021_highlight_reels.sql`.
3. `cp .env.example .env.local` and fill in your Supabase URL, anon key, service-role key, and Anthropic API key.
4. In Supabase → Authentication → URL Configuration, set the Site URL to your domain and add `https://YOUR-DOMAIN/auth/callback` as a redirect URL.
5. Run:
   ```bash
   npm install
   npm run dev
   ```
6. Make yourself admin: `update profiles set is_admin = true where id = '<your user id>';`

Deploy: push to GitHub, import the repo in Vercel, and add the same env vars.

## Usage tracking (PostHog)

Optional, free tier is plenty. Counts page views and key moments (account created, clip posted,
team joined, AI Match run, and so on) so you can see what pilot families actually use.
Kept minimal on purpose: no click autocapture, no session recording, no IP address, invite codes
scrubbed from addresses, "Do Not Track" respected.

1. Sign up at posthog.com, create a project (US or EU), and copy the **Project API key** (starts with `phc_`).
2. In PostHog project settings, turn on **Discard client IP data**.
3. In Vercel, add `NEXT_PUBLIC_POSTHOG_KEY` = that key. For an EU project also add
   `NEXT_PUBLIC_POSTHOG_HOST` = `https://eu.i.posthog.com`. Redeploy.

Without the key, nothing is sent.

## Error tracking (Sentry)

Off until you add a key. Create a free project at sentry.io (platform: Next.js), copy its DSN, then:
- **Website:** in Vercel → Settings → Environment Variables add `NEXT_PUBLIC_SENTRY_DSN` and redeploy.
- **App:** add `EXPO_PUBLIC_SENTRY_DSN` (same DSN is fine, or a separate React Native project) to the EAS build env.

Privacy: crash reports only. No session replay; no IPs, names, emails, cookies or request bodies are sent.

## Social features (v0.5)
- **Activity inbox** (`/activity`): likes, comments, follows, interest, invites, endorsements, RSVPs and club announcements, written by database triggers; unread badge
- **Quiet hours**: no push notifications to player (13–17) accounts midnight–6am New York time (NY SAFE for Kids Act); the inbox still records them
- **Sharing**: `/clips/[id]` and player pages with a branded link-preview image (no video frames, so no kids' faces in previews)
- **Search** (`/search`) and an **Everyone / Following** feed switch, both newest-first (no personalized algorithm for minors)
- **Player résumé**: past seasons and honors, plus a pinned clip
- **Coach tools**: private shortlist; verified coaches can endorse skills
- **Club pages** (`/clubs`): logo (AI-checked), teams, coaches (owner approves join requests), followers, announcements
- **Tryouts**: time and location, RSVP ("is going"), add-to-calendar (`/api/ics/[id]`), reminder the day before via `pg_cron`
- **Weekly challenges**: admins create them in `/admin`; families tag clips to enter
- **Editing**: player cards, teams, clips (caption, look, speed, label, privacy) and your name/town

## Clip editor (v0.4)
- Trim, six looks (Original, Floodlights, Golden hour, Night game, Retro, Spotlight), slow-mo, and a text label with presets
- Non-destructive: saved as instructions on the post (`trim_start`, `trim_end`, `speed`, `look`, `label_text`, `label_pos`) and applied by the players, so the original file is untouched
- Looks use brightness + tint + haze + vignette only, so they render the same on web, Android and iPhone (iOS views only support brightness filters). Defined once in `src/lib/edits.ts` (copied to `mobile/src/lib/edits.ts`)
- Labels go through the banned-word filter and the AI safety check with the caption

## Accounts & email (v0.3)
- Forgot password: `/forgot-password` sends a reset link; `/reset-password` sets the new one (app links to the website)
- Email alerts through Resend: coaches get an email when a family sends interest; families get one when a coach invites or declines. Sent by the database (`interests_email_hook` → `/api/hooks/interest`), so it works from the website and the app. Each person can turn alerts off in Settings
- "Bring this club to Wazza" on AI Match web results; `/admin` lists the most-requested clubs

## Safety & moderation (v0.2)
- Every clip is AI-screened (caption + 4 frames) before it's saved; only the server can create clips
- Banned-word filter on all text, including attempts to move kids to Snapchat/DMs
- Report and block on clips, comments, player cards and team listings; blocks hide content both ways
- `/admin` moderation queue with 24h tracking, ban users, verify coaches; admins get a push on every report
- Terms acceptance at signup, `/privacy`, `/terms`, `/support`, in-app account deletion

## Roadmap
- [ ] Linked teen + parent accounts (parent can view/approve a 13–17 player's activity)
- [ ] Video transcoding / thumbnails
- [ ] Club pages (multiple teams + coaches under one org)
- [ ] Paid featured listings for clubs
