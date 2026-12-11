import { APP_NAME, SUPPORT_EMAIL } from "@/lib/constants";

export const metadata = { title: `Support – ${APP_NAME}` };

export default function Support() {
  return (
    <article className="panel mx-auto max-w-2xl space-y-3 p-6 text-[15px] leading-relaxed sm:p-10">
      <h1 className="display-lg">Contact & support</h1>
      <p>Questions, safety concerns, or something you want taken down? Email us and a real person will respond.</p>
      <p className="text-lg font-semibold"><a className="font-semibold text-kit underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p>
      <h2 className="display-sm pt-4">Safety reports</h2>
      <p>Use <strong>Report</strong> on any clip or comment. We review every report within 24 hours and remove content and ban accounts that break our <a className="underline" href="/terms">Terms</a>.</p>
      <p>If a child is in immediate danger, call 911. To report child sexual exploitation, also contact the NCMEC CyberTipline at report.cybertip.org or 1-800-843-5678.</p>
      <h2 className="display-sm pt-4">Blocking</h2>
      <p>Tap <strong>Block</strong> on a clip or comment. You won&apos;t see that account&apos;s players, clips or comments, and they can&apos;t comment on yours or contact you. Manage blocked accounts under Me → Settings.</p>
      <h2 className="display-sm pt-4">Deleting your account</h2>
      <p>Go to Me → Settings → Delete account. This permanently deletes your profile, your players&apos; cards and every clip you uploaded.</p>
    </article>
  );
}
