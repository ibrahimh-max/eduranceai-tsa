import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Baby, BookOpen, Brain, GraduationCap, Loader2, School } from "lucide-react";
import {
  BrandAuthShell,
  BrandBackButton,
  BrandButton,
  BrandHeading,
  BrandInput,
  BrandSecondaryButton,
  BrandSelectableCard,
  BrandStepTransition,
} from "@/components/brand/BrandPrimitives";
import { session, useSession } from "@/modules/auth/session";
import { friendlyAuthError, validatePassword } from "@/lib/password";
import {
  appRedirectUrl,
  rememberPendingVerificationEmail,
  requiresEmailConfirmation,
} from "@/modules/auth/authLifecycle";
import {
  destinationForLearner,
  firstRunDestination,
  gradeForOnboardingLevel,
  levelsForStage,
  NAME_VOICE_PRIVACY_NOTE,
  nextStepAfterLevel,
  previousStep,
  stageNeedsBoard,
  STAGE_OPTIONS,
  SUPPORTED_DIAGNOSTIC_BOARDS,
  type LearningStage,
  type OnboardingLevel,
  type OnboardingStep,
} from "@/modules/onboarding/flow";
import {
  isReadyForAccountSetup,
  onboardingDraft,
  profilePlacementFromDraft,
  type OnboardingDraft,
} from "@/modules/onboarding/draft";

const STEPS = new Set<OnboardingStep>([
  "journey",
  "level",
  "unavailable",
  "child",
  "board",
  "parent",
  "contact",
  "password",
  "preparing",
]);

type SignupSearch = {
  step?: OnboardingStep;
};

export const Route = createFileRoute("/signup")({
  validateSearch: (search: Record<string, unknown>): SignupSearch => {
    const step =
      typeof search.step === "string" && STEPS.has(search.step as OnboardingStep)
        ? (search.step as OnboardingStep)
        : undefined;
    return step ? { step } : {};
  },
  head: () => ({
    meta: [
      { title: "Find your child's starting point — Edurance" },
      {
        name: "description",
        content: "A few thoughtful questions to prepare your child's Edurance learning space.",
      },
    ],
  }),
  component: ConversationalSignup,
});

const STAGE_ICONS = {
  starting_out: Baby,
  building_basics: BookOpen,
  growing_skills: Brain,
  high_school: GraduationCap,
} satisfies Record<LearningStage, typeof Baby>;

const STEP_PROGRESS: Record<OnboardingStep, number> = {
  journey: 1,
  level: 2,
  unavailable: 2,
  child: 3,
  board: 4,
  parent: 5,
  contact: 6,
  password: 7,
  preparing: 7,
};

function ConversationalSignup() {
  const navigate = useNavigate();
  const search: SignupSearch = Route.useSearch();
  const auth = useSession();
  const [draft, setDraft] = useState<OnboardingDraft>(() => onboardingDraft.read());
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finalizing = useRef(false);
  const step: OnboardingStep = search.step ?? draft.step;

  const saveDraft = useCallback((patch: Partial<OnboardingDraft>) => {
    const next = onboardingDraft.write(patch);
    setDraft(next);
    return next;
  }, []);

  const goTo = useCallback(
    (nextStep: OnboardingStep, replace = false) => {
      saveDraft({ step: nextStep });
      void navigate({ to: "/signup", search: { step: nextStep }, replace });
    },
    [navigate, saveDraft],
  );

  // Put the initial state in the URL so browser Back/Forward traverses the
  // same one-question flow instead of discarding the current draft.
  useEffect(() => {
    if (!search.step) goTo(draft.step, true);
    // Only normalize an absent search value; draft changes must not rewrite
    // a history entry the user just returned to.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.step]);

  const finishProfile = useCallback(
    async (currentDraft: OnboardingDraft) => {
      if (finalizing.current || !isReadyForAccountSetup(currentDraft)) return;
      finalizing.current = true;
      setBusy(true);
      setError(null);
      try {
        const placement = profilePlacementFromDraft(currentDraft);
        if (!placement) throw new Error("Please complete each onboarding question first.");
        await session.setProfile({
          name: currentDraft.childName.trim(),
          age: null,
          ...placement,
          avatar: "🦊",
        });
        const destination = firstRunDestination(placement.learningStage, placement.grade);
        onboardingDraft.clear();
        await new Promise((resolve) => window.setTimeout(resolve, 320));
        await navigate({ to: destination, replace: true });
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "We couldn't finish the profile yet.");
        finalizing.current = false;
        setBusy(false);
      }
    },
    [navigate],
  );

  useEffect(() => {
    if (!auth.user || auth.hydrating) return;
    const currentDraft = onboardingDraft.read();
    if (auth.onboardingComplete) {
      if (finalizing.current) return;
      // A completed profile always represents a returning user unless this
      // exact tab is completing the new-account transition now.
      const destination =
        currentDraft.step === "preparing" && isReadyForAccountSetup(currentDraft)
          ? destinationForLearner({
              firstRun: true,
              stage: currentDraft.stage,
              grade: currentDraft.grade ?? null,
            })
          : "/dashboard";
      onboardingDraft.clear();
      void navigate({ to: destination, replace: true });
      return;
    }
    if (
      currentDraft.step === "preparing" &&
      onboardingDraft.belongsToEmail(auth.user.email) &&
      isReadyForAccountSetup(currentDraft)
    ) {
      void finishProfile(currentDraft);
      return;
    }
    // Existing accounts without profiles retain the established recovery
    // path. An anonymous draft from another email is never applied to them.
    void navigate({ to: "/onboarding/board", replace: true });
  }, [auth.hydrating, auth.onboardingComplete, auth.user, finishProfile, navigate]);

  const back = () => {
    const target = previousStep(step, draft.stage);
    if (target) goTo(target);
  };

  const selectStage = (stage: LearningStage) => {
    const next: OnboardingDraft = { version: 1, step: "level", stage };
    onboardingDraft.replace(next);
    setDraft(next);
    void navigate({ to: "/signup", search: { step: "level" } });
  };

  const selectLevel = (level: OnboardingLevel) => {
    if (!draft.stage) return;
    const nextStep = nextStepAfterLevel(draft.stage, level);
    const next = saveDraft({
      level,
      grade: gradeForOnboardingLevel(level) ?? undefined,
      step: nextStep,
    });
    setDraft(next);
    void navigate({ to: "/signup", search: { step: nextStep } });
  };

  const createAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !isReadyForAccountSetup(draft)) return;
    const passwordCheck = validatePassword(password);
    if (!passwordCheck.ok) {
      setError(passwordCheck.message);
      return;
    }
    if (password !== confirmation) {
      setError("Passwords don't match.");
      return;
    }
    if (!agreed) {
      setError("Please accept the Terms and Privacy Policy to continue.");
      return;
    }
    setBusy(true);
    setError(null);
    const preparingDraft = saveDraft({ step: "preparing" });
    void navigate({ to: "/signup", search: { step: "preparing" }, replace: true });
    try {
      const result = await session.signUp(
        preparingDraft.parentName!,
        preparingDraft.email!,
        password,
        appRedirectUrl("/verify-email?redirect=/signup?step=preparing"),
      );
      if (!requiresEmailConfirmation(result)) {
        await finishProfile(preparingDraft);
      } else {
        // Confirmation-required projects return no session. Keep the
        // email-bound draft in this tab and complete it after the provider
        // confirms the address and establishes a session.
        rememberPendingVerificationEmail(preparingDraft.email!);
        await navigate({
          to: "/verify-email",
          search: { redirect: "/signup?step=preparing" },
          replace: true,
        });
      }
    } catch (cause) {
      saveDraft({ step: "password" });
      void navigate({ to: "/signup", search: { step: "password" }, replace: true });
      setError(friendlyAuthError(cause));
      setBusy(false);
    }
  };

  const progress = { current: STEP_PROGRESS[step], total: 7, label: "Getting started" };

  return (
    <BrandAuthShell progress={progress}>
      <BrandStepTransition stepKey={step}>
        {step !== "journey" && step !== "preparing" ? <BrandBackButton onClick={back} /> : null}

        {step === "journey" ? (
          <>
            <BrandHeading
              eyebrow="Let’s find the right starting point"
              title="Where is your child in their learning journey?"
              description="Choose the description that feels closest today. You can always adjust their path later."
            />
            <div className="grid gap-3 md:grid-cols-2">
              {STAGE_OPTIONS.map((option) => {
                const Icon = STAGE_ICONS[option.id];
                return (
                  <BrandSelectableCard
                    key={option.id}
                    active={draft.stage === option.id}
                    onClick={() => selectStage(option.id)}
                    title={option.label}
                    description={option.description}
                    eyebrow={option.levelSummary}
                    icon={<Icon className="h-5 w-5" aria-hidden="true" />}
                  />
                );
              })}
            </div>
            <p className="mt-6 text-center text-sm text-white/55">
              Already have an account?{" "}
              <Link
                to="/login"
                className="font-bold text-[var(--brand-primary)] underline underline-offset-4"
              >
                Log in
              </Link>
            </p>
          </>
        ) : null}

        {step === "level" && draft.stage ? (
          <>
            <BrandHeading
              eyebrow="Their current level"
              title={
                draft.stage === "starting_out"
                  ? "Which early-learning level fits best?"
                  : "What grade is your child in?"
              }
              description="This helps Edurance choose only learning experiences that match the level you select."
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {levelsForStage(draft.stage).map((option) => (
                <BrandSelectableCard
                  key={option.id}
                  active={draft.level === option.id}
                  onClick={() => selectLevel(option.id)}
                  title={option.label}
                />
              ))}
            </div>
          </>
        ) : null}

        {step === "unavailable" ? (
          <>
            <BrandHeading
              eyebrow="Learning level ready"
              title="We can save this starting point safely."
              description="Continue without assigning a made-up grade or curriculum board."
            />
            <div className="rounded-3xl border border-[color:var(--brand-primary)]/35 bg-[color:var(--brand-primary)]/10 p-5 text-sm leading-relaxed text-white/70">
              Early and foundational learners keep their explicit learning stage and level while the
              legacy numeric grade remains empty.
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <BrandButton type="button" onClick={() => goTo("child")}>
                Continue
              </BrandButton>
              <BrandSecondaryButton type="button" onClick={back}>
                Choose another level
              </BrandSecondaryButton>
            </div>
          </>
        ) : null}

        {step === "child" ? (
          <QuestionForm
            eyebrow="Meet the learner"
            title="What's your child's name?"
            description="We’ll use their first name to make the experience feel welcoming."
            button="Continue"
            disabled={(draft.childName?.trim().length ?? 0) < 2}
            onSubmit={() => goTo(stageNeedsBoard(draft.stage) ? "board" : "parent")}
          >
            <BrandInput
              id="child-name"
              label="Child's name"
              value={draft.childName ?? ""}
              onChange={(event) => saveDraft({ childName: event.target.value })}
              autoComplete="off"
              placeholder="e.g. Aanya"
              required
              autoFocus
              aria-describedby="child-name-privacy"
            />
            <p id="child-name-privacy" className="mt-3 text-xs leading-relaxed text-white/55">
              {NAME_VOICE_PRIVACY_NOTE}
            </p>
          </QuestionForm>
        ) : null}

        {step === "board" ? (
          <>
            <BrandHeading
              eyebrow="Curriculum"
              title="Which board does your child follow?"
              description="Only boards with a current Grades 6–10 diagnostic are shown."
            />
            <div className="grid gap-3 sm:grid-cols-2">
              {SUPPORTED_DIAGNOSTIC_BOARDS.map((board) => (
                <BrandSelectableCard
                  key={board.id}
                  active={draft.board === board.id}
                  onClick={() => saveDraft({ board: board.id })}
                  title={board.label}
                  description={board.description}
                  icon={<School className="h-5 w-5" aria-hidden="true" />}
                />
              ))}
            </div>
            <BrandButton
              type="button"
              disabled={!draft.board}
              onClick={() => goTo("parent")}
              className="mt-6 w-full sm:w-auto"
            >
              Continue
            </BrandButton>
          </>
        ) : null}

        {step === "parent" ? (
          <QuestionForm
            eyebrow="For the grown-up"
            title="And what should we call you?"
            description="This name stays with the parent account that manages this learning space."
            button="Continue"
            disabled={(draft.parentName?.trim().length ?? 0) < 2}
            onSubmit={() => goTo("contact")}
          >
            <BrandInput
              id="parent-name"
              label="Your name"
              value={draft.parentName ?? ""}
              onChange={(event) => saveDraft({ parentName: event.target.value })}
              autoComplete="name"
              placeholder="e.g. Meera Rao"
              required
              autoFocus
            />
          </QuestionForm>
        ) : null}

        {step === "contact" ? (
          <QuestionForm
            eyebrow="Account contact"
            title="Where can Edurance reach you?"
            description="Your email will be your login. A phone number is optional contact information only—it is never used to sign in."
            button="Continue"
            disabled={!/^\S+@\S+\.\S+$/.test(draft.email ?? "")}
            onSubmit={() => goTo("password")}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <BrandInput
                id="parent-email"
                type="email"
                label="Email address"
                value={draft.email ?? ""}
                onChange={(event) => saveDraft({ email: event.target.value })}
                autoComplete="email"
                placeholder="you@example.com"
                required
                autoFocus
              />
              <BrandInput
                id="parent-phone"
                type="tel"
                label="Phone (optional)"
                hint="Contact information only. Not used for authentication."
                value={draft.phone ?? ""}
                onChange={(event) => saveDraft({ phone: event.target.value })}
                autoComplete="tel"
                placeholder="Your phone number"
              />
            </div>
          </QuestionForm>
        ) : null}

        {step === "password" ? (
          <form onSubmit={createAccount}>
            <BrandHeading
              eyebrow="Secure the account"
              title="Create your password"
              description="Use at least 8 characters with uppercase, lowercase, a number and a symbol."
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <BrandInput
                id="new-password"
                type="password"
                label="Password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                required
                autoFocus
              />
              <BrandInput
                id="confirm-password"
                type="password"
                label="Confirm password"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                autoComplete="new-password"
                required
              />
            </div>
            <label className="mt-5 flex items-start gap-3 text-sm leading-relaxed text-white/65">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(event) => setAgreed(event.target.checked)}
                className="mt-1 h-4 w-4 accent-[var(--brand-primary)]"
              />
              <span>
                I agree to the Edurance{" "}
                <Link
                  to="/terms"
                  className="font-bold text-[var(--brand-primary)] underline underline-offset-4"
                >
                  Terms
                </Link>{" "}
                and{" "}
                <Link
                  to="/privacy"
                  className="font-bold text-[var(--brand-primary)] underline underline-offset-4"
                >
                  Privacy Policy
                </Link>
                .
              </span>
            </label>
            {error ? (
              <p className="mt-4 text-sm font-semibold text-[#ff9c9c]" role="alert">
                {error}
              </p>
            ) : null}
            <BrandButton type="submit" disabled={busy} className="mt-6 w-full sm:w-auto">
              {busy ? "Creating account…" : "Create learning space"}
            </BrandButton>
          </form>
        ) : null}

        {step === "preparing" ? (
          <div className="py-10 text-center" role="status" aria-live="polite">
            <Loader2
              className="mx-auto h-8 w-8 animate-spin text-[var(--brand-primary)]"
              aria-hidden="true"
            />
            <h1 className="mt-5 font-display text-3xl font-extrabold text-white">
              Preparing {draft.childName ? `${draft.childName.trim()}'s` : "your child's"} learning
              space…
            </h1>
            <p className="mx-auto mt-3 max-w-lg text-sm text-white/55">
              We’re connecting the right starting point and getting everything ready.
            </p>
            {error ? (
              <div className="mt-6">
                <p className="text-sm font-semibold text-[#ff9c9c]" role="alert">
                  {error}
                </p>
                {auth.user ? (
                  <BrandButton
                    type="button"
                    onClick={() => void finishProfile(onboardingDraft.read())}
                    className="mt-4"
                  >
                    Try again
                  </BrandButton>
                ) : (
                  <Link
                    to="/login"
                    search={{ redirect: "/signup?step=preparing" }}
                    className="mt-4 inline-block font-bold text-[var(--brand-primary)] underline"
                  >
                    Log in to finish setup
                  </Link>
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </BrandStepTransition>
    </BrandAuthShell>
  );
}

function QuestionForm({
  eyebrow,
  title,
  description,
  button,
  disabled,
  onSubmit,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  button: string;
  disabled: boolean;
  onSubmit: () => void;
  children: React.ReactNode;
}) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!disabled) onSubmit();
      }}
    >
      <BrandHeading eyebrow={eyebrow} title={title} description={description} />
      {children}
      <BrandButton type="submit" disabled={disabled} className="mt-6 w-full sm:w-auto">
        {button}
      </BrandButton>
    </form>
  );
}
