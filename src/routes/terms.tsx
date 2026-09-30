import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/brand/LegalPage";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [{ title: "Terms — Edurance" }] }),
  component: Terms,
});

export function Terms() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Terms of Use"
      summary="The baseline rules for parents and learners using Edurance."
    >
      <section>
        <h2>1. Using Edurance</h2>
        <p>
          Edurance provides educational activities, progress tools and related account features. A
          parent or guardian creates and manages the account and is responsible for supervising a
          child's use of the service.
        </p>
      </section>
      <section>
        <h2>2. Accounts</h2>
        <p>
          Provide accurate account information, protect your login credentials and tell Edurance if
          you believe the account has been accessed without permission. Do not share access in a way
          that compromises a learner's privacy or the security of the service.
        </p>
      </section>
      <section>
        <h2>3. Educational content</h2>
        <p>
          Learning activities and automated guidance support practice and reflection. They do not
          replace a teacher, school curriculum, professional assessment or advice tailored by a
          qualified professional. Results should be interpreted with appropriate adult judgment.
        </p>
      </section>
      <section>
        <h2>4. Acceptable use</h2>
        <ul>
          <li>Do not misuse, disrupt, probe or attempt unauthorized access to the service.</li>
          <li>Do not upload unlawful, harmful or rights-infringing material.</li>
          <li>Do not use Edurance to harm, impersonate or exploit another person.</li>
          <li>Do not copy or redistribute protected product content except where law permits.</li>
        </ul>
      </section>
      <section>
        <h2>5. Availability and changes</h2>
        <p>
          Features may change as the learning experience develops. Edurance may restrict access
          where reasonably necessary to protect learners, accounts, the service or other users.
          Material changes to these terms should be presented with an updated effective date.
        </p>
      </section>
      <section>
        <h2>6. Ending use</h2>
        <p>
          A parent or guardian may stop using the service. Account deletion and data-handling
          procedures must be finalized and published as part of founder and legal review.
        </p>
      </section>
      <section>
        <h2>7. Questions and legal notices</h2>
        <p>
          The legal entity name, official notice email, jurisdiction and governing-law language are
          intentionally not stated here until they are verified by Edurance's founder and legal
          counsel.
        </p>
      </section>
    </LegalPage>
  );
}
