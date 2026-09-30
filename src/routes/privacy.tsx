import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/brand/LegalPage";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: "Privacy — Edurance" }] }),
  component: Privacy,
});

export function Privacy() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Privacy Notice"
      summary="A baseline explanation of information used to provide and protect Edurance."
    >
      <section>
        <h2>1. Who this notice is for</h2>
        <p>
          Edurance is designed around a parent- or guardian-managed account with an associated
          learner profile. The adult account holder should review this notice and supervise the
          learner's use of the service.
        </p>
      </section>
      <section>
        <h2>2. Information involved</h2>
        <ul>
          <li>Parent account details, such as name, email and optional contact information.</li>
          <li>
            Learner profile details selected during onboarding, such as name and learning level.
          </li>
          <li>
            Learning activity, answers, progress and interactions needed to provide the experience.
          </li>
          <li>
            Technical, authentication and security information needed to operate and protect
            accounts.
          </li>
          <li>Content a parent or learner chooses to submit through available product features.</li>
        </ul>
      </section>
      <section>
        <h2>3. Why information is used</h2>
        <p>
          Information is used to authenticate accounts, provide learning activities, save progress,
          adapt the experience, support users, maintain reliability, prevent misuse and improve the
          product. Edurance should not use learner information for purposes that are incompatible
          with this learning context without providing appropriate notice and choices.
        </p>
      </section>
      <section>
        <h2>4. Service providers and disclosures</h2>
        <p>
          Edurance may rely on hosting, authentication and other technology providers to operate the
          product. A verified, current provider list and legally required disclosure language must
          be completed during founder and legal review. Information may also be disclosed where
          required by law or needed to protect people, accounts and the service.
        </p>
      </section>
      <section>
        <h2>5. Children's privacy</h2>
        <p>
          Because Edurance supports children, parental involvement, age-appropriate design and data
          minimization are important. The launch jurisdictions, age thresholds, consent process and
          any school-specific obligations require formal legal review before public production use.
        </p>
      </section>
      <section>
        <h2>6. Security, retention and choices</h2>
        <p>
          Edurance uses account and platform safeguards intended to protect information. No online
          service can promise absolute security. Specific retention periods, export procedures,
          correction requests and deletion workflows must be verified and published before launch;
          this baseline does not make unsupported retention promises.
        </p>
      </section>
      <section>
        <h2>7. Contact and updates</h2>
        <p>
          The official privacy contact, accountable legal entity and jurisdiction-specific rights
          must be inserted after founder and legal review. Future material updates should be shown
          with a revised date and, where appropriate, an in-product notice.
        </p>
      </section>
    </LegalPage>
  );
}
