import { APP_NAME, SUPPORT_EMAIL } from "@/lib/constants";

export const metadata = { title: `Terms of Use – ${APP_NAME}` };
const COMPANY = process.env.NEXT_PUBLIC_COMPANY_NAME || "[COMPANY LEGAL NAME]";

export default function Terms() {
  return (
    <article className="card space-y-3 text-sm leading-relaxed">
      <h1 className="text-2xl font-black">Terms of Use</h1>
      <p className="text-neutral-500">Effective December 10, 2026. These terms are an agreement between you and {COMPANY}. By creating an account you agree to them.</p>

      <h2 className="text-base font-bold">1. Eligibility</h2>
      <p>You must be 13 or older to have an account. Parents and guardians may create player cards for their own children of any age and are responsible for everything posted for them. Players 13–17 should use {APP_NAME} with a parent&apos;s permission.</p>

      <h2 className="text-base font-bold">2. Zero tolerance for objectionable content and abusive users</h2>
      <p>You may not post or send anything that is sexual or suggestive, violent, hateful, harassing or bullying, that shows drugs, alcohol or weapons, that reveals someone&apos;s private info (address, school, phone), or that tries to move a minor into private contact off {APP_NAME}. You may not impersonate others, post other people&apos;s children without their parent&apos;s permission, or spam. We remove violating content, and we ban accounts that break these rules, without warning. We review reports within 24 hours.</p>

      <h2 className="text-base font-bold">3. Coaches</h2>
      <p>Coaches must represent real teams, post accurate information, communicate with families only through {APP_NAME}&apos;s interest system, and follow their club&apos;s and U.S. Soccer&apos;s SafeSport policies. A &quot;Verified&quot; badge means we confirmed club affiliation and SafeSport certification at the time of verification. It is not a guarantee of conduct.</p>

      <h2 className="text-base font-bold">4. Your content</h2>
      <p>You own what you post. You give {COMPANY} a non-exclusive, royalty-free license to host, display, and distribute it within {APP_NAME} to run the service. That license ends when you delete the content or your account. Only post videos you have the right to share.</p>

      <h2 className="text-base font-bold">5. AI features</h2>
      <p>AI Match suggestions and moderation decisions are automated and can be wrong. Do your own research before choosing a team. Moderation decisions can be appealed by emailing us.</p>

      <h2 className="text-base font-bold">6. No guarantees</h2>
      <p>{APP_NAME} helps families and teams find each other. We don&apos;t guarantee a roster spot, playing time, or the accuracy of team listings. The service is provided &quot;as is&quot;. To the extent the law allows, {COMPANY} is not liable for indirect or consequential damages.</p>

      <h2 className="text-base font-bold">7. Ending your account</h2>
      <p>You can delete your account any time from Me → Settings. We may suspend or terminate accounts that violate these terms.</p>

      <h2 className="text-base font-bold">8. Apple</h2>
      <p>If you downloaded {APP_NAME} from the App Store, these terms are between you and {COMPANY}, not Apple. Apple has no obligation to provide support or maintenance, and Apple&apos;s standard Licensed Application End User License Agreement also applies to the extent these terms don&apos;t cover something.</p>

      <h2 className="text-base font-bold">9. Contact</h2>
      <p><a className="text-pitch underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. These terms are governed by the laws of New York.</p>
      <p className="text-xs text-neutral-400">Template. Have counsel review before launch.</p>
    </article>
  );
}
