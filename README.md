# Pitchside ⚽

A social app for youth soccer. Players post highlight clips. Coaches and clubs post teams, open roster spots, tryouts and guest-player needs. AI helps families find teams that fit.

**Stack:** Next.js 16 (App Router) · Supabase (Postgres, Auth, Storage) · Tailwind 4 · Claude API for matching

## Features (v0.1)
- **Clip feed**: vertical video feed with likes, comments and reports
- **Player cards**: birth year, age group, level, positions, bio, "looking for a team" flag, followers
- **Clip privacy**: clips are public by default. Any clip can be set to private, which means only the owner plus coaches of teams the player has sent interest to can see it.
- **Team finder**: filter open spots by birth year, boys/girls, level, town and type (roster / tryout / guest)
- **Interest flow**: a family taps "I'm interested", and the coach replies with Invite or Decline plus a note
- **AI Match**: family describes needs (drive time, budget, nights, playing time vs. competition), and Claude ranks the open spots with reasons and watch-outs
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
2. In the SQL editor, run `supabase/migrations/0001_init.sql`.
3. `cp .env.example .env.local` and fill in your Supabase URL, anon key, service-role key, and Anthropic API key.
4. In Supabase → Authentication → URL Configuration, set the Site URL to your domain and add `https://YOUR-DOMAIN/auth/callback` as a redirect URL.
5. Run:
   ```bash
   npm install
   npm run dev
   ```
6. Make yourself admin: `update profiles set is_admin = true where id = '<your user id>';`

Deploy: push to GitHub, import the repo in Vercel, and add the same env vars.

## Roadmap
- [ ] Admin moderation queue page (reports and coach verification)
- [ ] Linked teen + parent accounts (parent can view/approve a 13–17 player's activity)
- [ ] Video transcoding / thumbnails, 60s length cap
- [ ] Push / email notifications for interest replies
- [ ] Club pages (multiple teams + coaches under one org)
- [ ] Paid featured listings for clubs
