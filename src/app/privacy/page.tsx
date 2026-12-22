import { APP_NAME, SUPPORT_EMAIL } from "@/lib/constants";

export const metadata = { title: `Privacy Policy – ${APP_NAME}` };
const COMPANY = process.env.NEXT_PUBLIC_COMPANY_NAME || "[COMPANY LEGAL NAME]";
const UPDATED = "December 10, 2026";

export default function Privacy() {
  return (
    <article className="panel mx-auto max-w-2xl space-y-3 p-6 text-[15px] leading-relaxed sm:p-10">
      <h1 className="display-lg">Privacy Policy</h1>
      <p className="text-ink-soft">Last updated {UPDATED}. {APP_NAME} is operated by {COMPANY} (&quot;we&quot;).</p>

      <h2 className="display-sm pt-4">Who uses {APP_NAME}</h2>
      <p>{APP_NAME} is for youth soccer families, players 13 and older, and coaches. Children under 13 cannot create accounts. A parent or guardian creates the account and manages the child&apos;s player card and clips. We do not knowingly collect personal information directly from children under 13. If you believe a child under 13 created an account, email us and we&apos;ll delete it.</p>

      <h2 className="display-sm pt-4">What we collect</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li><strong>Account info:</strong> email, password (stored hashed by our auth provider), display name, town, and role (parent, player, coach).</li>
        <li><strong>Player card:</strong> first name and last initial, birth year, boys/girls, positions, level, town, and an optional short bio. We never ask for full last name, date of birth, school, or home address. Players 13+ confirm their age at sign-up; we don&apos;t store the date they enter.</li>
        <li><strong>Content you post:</strong> videos, captions, comments, likes, follows, and interest messages to coaches.</li>
        <li><strong>Direct messages:</strong> chats between coaches and parents, and recruiting chats between a player, their linked parent and a college coach, including the text, who sent it and when.</li>
        <li><strong>Card views:</strong> when a verified coach opens a player card, we record which coach and when, and show that to whoever runs the card (the parent, or the teen for their own card). Views from other accounts aren&apos;t recorded.</li>
        <li><strong>Saved clips:</strong> the clips you bookmark are kept in a list only you can see. Players aren&apos;t told when someone saves their clip.</li>
        <li><strong>Team rosters:</strong> when you join a team with a coach&apos;s invite link, your player&apos;s name, birth year and positions show on that team&apos;s roster. Only the coach and families on the team can see it. You can leave at any time, and the coach can remove a player.</li>
        <li><strong>Highlight reels:</strong> when you make a reel, we combine the clips you pick into one video stored with your clips. A reel has a shareable link only if every clip in it is public; otherwise only your family can watch it. Deleting the reel deletes the video.</li>
        <li><strong>Recruiting details:</strong> a player&apos;s high school graduation year (optional), a teen&apos;s linked parent account, and for college coaches their school, division and staff directory link.</li>
        <li><strong>Team info (coaches):</strong> club, team, schedule, cost and openings.</li>
        <li><strong>Device info:</strong> a push notification address for each phone or browser where you turn on notifications (removed when you turn them off or sign out).</li>
        <li><strong>Safety data:</strong> reports you file, accounts you block, and moderation decisions.</li>
      </ul>
      <p>We don&apos;t sell personal information, show third-party ads, or use advertising trackers.</p>

      <h2 className="display-sm pt-4">How we use it</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>To run the app: show clips, connect families with teams, and send notifications you&apos;ve turned on.</li>
        <li><strong>Safety:</strong> every uploaded clip&apos;s caption and a few still frames are checked by an AI model before posting, and reports are reviewed by people.</li>
        <li><strong>AI Match:</strong> when you use it, your player card details (not the player&apos;s name), your town and what you type are sent to an AI model to rank team spots on Wazza and to search the web for nearby clubs and tryouts. Web searches use only general details like town, age group and level.</li>
        <li><strong>Improving the app:</strong> we count which pages are visited and when key things happen (for example, an account is created, a clip is posted, a family joins a team), tied to your account&apos;s random ID. We don&apos;t record your name, email, messages, what you type, your IP address, or recordings of your screen, and this isn&apos;t used for ads or shared to build profiles. If your browser sends &quot;Do Not Track&quot;, page visits aren&apos;t counted.</li>
      </ul>

      <h2 className="display-sm pt-4">Who can see what</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Public clips and player cards (first name + last initial) are visible to anyone, including people without an account.</li>
        <li>Private clips are visible only to the account owner, to coaches of teams you&apos;ve sent interest to, and to the coach of a team your player is on.</li>
        <li>Interest messages are visible only to you and that team&apos;s coach.</li>
        <li>Direct messages are between coaches and parents. Players 13 and older can message only verified college coaches, and only after linking a parent account; that parent is automatically included in every such chat and sees every message. Club and youth coaches contact players through a parent. A chat is visible only to the two people in it. If someone reports a message, our moderators can read that chat to review the report. Messages are checked against a list of banned words, and we don&apos;t sell or advertise based on them.</li>
        <li>Blocked accounts can&apos;t see your players, clips or comments.</li>
      </ul>

      <h2 className="display-sm pt-4">Service providers</h2>
      <p>We use Supabase (database, login, video storage), Vercel (website hosting), Anthropic (AI moderation and matching; it doesn&apos;t use our data to train its models under its commercial terms), PostHog (usage counts, as described above), Sentry (error reports), and Expo/Apple/Google (push notifications). They process data only to provide their service to us.</p>

      <h2 className="display-sm pt-4">Retention & deletion</h2>
      <p>We keep your data while your account is open. You can delete any clip at any time. Me → Settings → Delete account permanently deletes your account, player cards, clips and comments right away. Backups roll off within 7 days. Parents can review or delete their child&apos;s information at any time this way, or by emailing us.</p>

      <h2 className="display-sm pt-4">Your rights</h2>
      <p>You can access, correct, or delete your information in the app, or email us. Depending on where you live (for example, California or New York), you may have additional rights. We will honor them.</p>

      <h2 className="display-sm pt-4">Security</h2>
      <p>Data is encrypted in transit. Videos are stored privately and served through short-lived links. Database access rules ensure people only see what they&apos;re allowed to.</p>

      <h2 className="display-sm pt-4">Contact</h2>
      <p>{COMPANY} · <a className="font-semibold text-kit underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p>
      <p className="text-xs text-ink-soft">Template. Have counsel review before launch.</p>
    </article>
  );
}
